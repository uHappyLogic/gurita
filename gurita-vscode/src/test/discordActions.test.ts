import { test } from 'node:test';
import * as assert from 'node:assert';
import {
  ASK_MISSION_LABEL,
  AUTO_ASSIGN_LABEL,
  BUTTON_STYLE,
  CANCEL_PAUSE_LABEL,
  COMPONENT,
  DESKTOP_REFUSAL,
  LABEL_LIMIT,
  NEW_TASK_LABEL,
  PAUSE_LABEL,
  RECIPE_ROWS,
  ROW_LIMIT,
  allButtons,
  discordRefusal,
  interactiveRefusal,
  leftOutLine,
  statusButtons,
  statusComponents,
} from '../discordActions';
import { CUSTOM_ID_LIMIT, buttonKey } from '../discordInteractions';
import type { StatusActions, StatusRecipe } from '../pane';

// The buttons a mission's status message in Discord draws out of what its page lists, and the two
// refusals that are Discord's alone, each pinned on plain values: no request is made, and the
// buttons' resolution and start are pinned against the page's own start in `pane.test.ts`.

const MISSION = 'gurita-vscode/mission_discord-bridge/';

function recipe(name: string, primary = false, variant = 'default', variants = 1): StatusRecipe {
  return { name, variant, variants, primary };
}

test("the status message draws the page's recipes for the step, the primary one in Discord's primary style, then Auto-assign on a row of its own", () => {
  const actions: StatusActions = {
    recipes: [recipe('Approve picks and review again'), recipe('Derive tasks', true), recipe('Derive and complete tasks')],
    missionActions: [],
  };
  const buttons = statusButtons(MISSION, actions);
  assert.deepStrictEqual(
    allButtons(buttons).map((each) => [each.label, each.action, each.primary]),
    [
      ['Approve picks and review again', { kind: 'recipe', mission: MISSION, recipe: 'Approve picks and review again' }, false],
      ['Derive tasks', { kind: 'recipe', mission: MISSION, recipe: 'Derive tasks' }, true],
      ['Derive and complete tasks', { kind: 'recipe', mission: MISSION, recipe: 'Derive and complete tasks' }, false],
      [AUTO_ASSIGN_LABEL, { kind: 'autoAssign', mission: MISSION }, false],
    ],
  );
  assert.deepStrictEqual(statusComponents(buttons), [
    {
      type: COMPONENT.row,
      components: [
        { type: COMPONENT.button, style: BUTTON_STYLE.secondary, label: 'Approve picks and review again', custom_id: buttons.recipes[0].key },
        { type: COMPONENT.button, style: BUTTON_STYLE.primary, label: 'Derive tasks', custom_id: buttons.recipes[1].key },
        { type: COMPONENT.button, style: BUTTON_STYLE.secondary, label: 'Derive and complete tasks', custom_id: buttons.recipes[2].key },
      ],
    },
    { type: COMPONENT.row, components: [{ type: COMPONENT.button, style: BUTTON_STYLE.secondary, label: AUTO_ASSIGN_LABEL, custom_id: buttons.missionWide[0].key }] },
  ]);
  assert.strictEqual(buttons.leftOut, 0);
  assert.strictEqual(leftOutLine(buttons.leftOut), undefined, 'no line while every recipe is drawn');
});

test('while a task run goes the mission-wide row holds Pause execution, or Cancel pause while a pause is pending, before Auto-assign, and neither while none goes', () => {
  const at = (pause: boolean | undefined) =>
    statusButtons(MISSION, { recipes: [recipe('Complete tasks', true)], missionActions: [], ...(pause === undefined ? {} : { pause }) }).missionWide.map((each) => [each.label, each.action]);
  assert.deepStrictEqual(at(undefined), [[AUTO_ASSIGN_LABEL, { kind: 'autoAssign', mission: MISSION }]]);
  assert.deepStrictEqual(at(true), [
    [PAUSE_LABEL, { kind: 'pause', mission: MISSION, pause: true }],
    [AUTO_ASSIGN_LABEL, { kind: 'autoAssign', mission: MISSION }],
  ]);
  assert.deepStrictEqual(at(false), [
    [CANCEL_PAUSE_LABEL, { kind: 'pause', mission: MISSION, pause: false }],
    [AUTO_ASSIGN_LABEL, { kind: 'autoAssign', mission: MISSION }],
  ]);
  assert.deepStrictEqual(statusButtons(MISSION, undefined), { recipes: [], missionWide: [], leftOut: 0 }, 'a mission the read does not list draws none');
});

test("a recipe offering more than one variant names the one selected, and a button's key is drawn for the status message and that variant, so a changed selection makes it stale", () => {
  const one = statusButtons(MISSION, { recipes: [recipe('Review requirements', true, 'opus', 2), recipe('Finish mission')], missionActions: [] });
  assert.deepStrictEqual(one.recipes.map((each) => each.label), ['Review requirements (opus)', 'Finish mission']);
  const action = { kind: 'recipe', mission: MISSION, recipe: 'Review requirements' } as const;
  assert.strictEqual(one.recipes[0].key, buttonKey(action, { message: 'status', variant: 'opus' }));
  assert.ok(one.recipes[0].key.length <= CUSTOM_ID_LIMIT);
  const other = statusButtons(MISSION, { recipes: [recipe('Review requirements', true, 'sonnet', 2), recipe('Finish mission')], missionActions: [] });
  assert.notStrictEqual(other.recipes[0].key, one.recipes[0].key, 'another variant selected, another key');
  assert.strictEqual(other.recipes[1].key, one.recipes[1].key, 'an unchanged button keeps its key');
  assert.strictEqual(other.missionWide[0].key, buttonKey({ kind: 'autoAssign', mission: MISSION }, { message: 'status' }));
});

test('New task and Ask in mission context stand on the mission-wide row in the page\'s order, each on its selected variant, asking in a modal for the issue or the question, and a changed selection makes it stale', () => {
  const missionActions = (taskVariant?: string) => [
    { button: 'discussTask' as const, ...(taskVariant === undefined ? {} : { variant: taskVariant }), variants: taskVariant === undefined ? 0 : 2 },
    { button: 'askMission' as const, variant: 'default', variants: 1 },
  ];
  const buttons = statusButtons(MISSION, { recipes: [recipe('Complete tasks', true)], missionActions: missionActions('opus'), pause: true });
  assert.deepStrictEqual(
    buttons.missionWide.map((each) => [each.label, each.action, each.asks]),
    [
      [PAUSE_LABEL, { kind: 'pause', mission: MISSION, pause: true }, undefined],
      [`${NEW_TASK_LABEL} (opus)`, { kind: 'missionAction', button: 'discussTask', mission: MISSION, values: {} }, ['issue description']],
      [ASK_MISSION_LABEL, { kind: 'missionAction', button: 'askMission', mission: MISSION, values: {} }, ['question']],
      [AUTO_ASSIGN_LABEL, { kind: 'autoAssign', mission: MISSION }, undefined],
    ],
  );
  const newTask = buttons.missionWide[1];
  assert.strictEqual(newTask.key, buttonKey(newTask.action, { message: 'status', variant: 'opus' }));
  const other = statusButtons(MISSION, { recipes: [recipe('Complete tasks', true)], missionActions: missionActions('sonnet') });
  assert.notStrictEqual(other.missionWide[0].key, newTask.key, 'another variant selected, another key');
  assert.strictEqual(other.missionWide[1].key, buttons.missionWide[2].key, 'an unchanged button keeps its key');
  const disabled = statusButtons(MISSION, { recipes: [], missionActions: missionActions(undefined) });
  assert.strictEqual(disabled.missionWide[0].label, NEW_TASK_LABEL, 'a button the page draws disabled is still drawn, its click refused in the page\'s words');
});

test("the recipes past Discord's rows are left out, the mission-wide row kept, and a label past 80 characters is cut", () => {
  const many = Array.from({ length: RECIPE_ROWS * ROW_LIMIT + 3 }, (_, index) => recipe(`Recipe ${index + 1}`));
  const buttons = statusButtons(MISSION, { recipes: many, missionActions: [], pause: true });
  const components = statusComponents(buttons) as { components: unknown[] }[];
  assert.strictEqual(components.length, RECIPE_ROWS + 1, 'five rows, the last the mission-wide one');
  assert.ok(components.every((row) => row.components.length <= ROW_LIMIT));
  assert.deepStrictEqual(buttons.recipes.map((each) => each.label).slice(-1), [`Recipe ${RECIPE_ROWS * ROW_LIMIT}`]);
  assert.strictEqual(buttons.leftOut, 3);
  assert.strictEqual(leftOutLine(3), '3 more actions stand on the mission page only.');
  assert.strictEqual(leftOutLine(1), '1 more action stands on the mission page only.');
  assert.deepStrictEqual(buttons.missionWide.map((each) => each.label), [PAUSE_LABEL, AUTO_ASSIGN_LABEL]);

  const long = statusButtons(MISSION, { recipes: [recipe('A'.repeat(90))], missionActions: [] }).recipes[0].label;
  assert.strictEqual([...long].length, LABEL_LIMIT);
  assert.ok(long.endsWith('…'));
});

test("Discord refuses a variant whose last line goes to Claude Desktop, and one holding an interactive line on Antigravity or Codex, an action of that one line and a chain ending in it alike, each with its reason", () => {
  const headless = 'claude -p "/gurita:derive-tasks --mission <path>" --dangerously-skip-permissions --model "fable" --effort xhigh;';
  const desktop = 'claude-desktop "/gurita:recommend-all-open-questions --mission <path>"; # interactive';
  const agy = 'agy -i "/gurita:discuss-open-question --mission <path> <Short Title>. <note>" --model "gemini-4-argon" --effort medium; # interactive';
  const codex = "codex '$gurita:recommend-all-open-questions --mission <path>' --dangerously-bypass-approvals-and-sandbox -m \"gpt-5.5\" -c model_reasoning_effort=high; # interactive";
  const claude = 'claude "/gurita:recommend-all-open-questions --mission <path>" --dangerously-skip-permissions --model "fable" --effort xhigh; # interactive';

  assert.strictEqual(discordRefusal([desktop]), DESKTOP_REFUSAL, 'a one-line variant sent to Claude Desktop');
  assert.strictEqual(discordRefusal([headless, desktop]), DESKTOP_REFUSAL, 'a chain whose last line goes to Claude Desktop');
  assert.strictEqual(discordRefusal([agy]), interactiveRefusal('Antigravity'), 'an action of one interactive Antigravity line');
  assert.strictEqual(discordRefusal([headless, codex]), interactiveRefusal('Codex'), 'a chain ending in an interactive Codex line');
  assert.match(DESKTOP_REFUSAL, /Claude Desktop/);
  assert.match(interactiveRefusal('Codex'), /interactive line on Codex.*Remote Control/);

  assert.strictEqual(discordRefusal([headless, claude]), undefined, "a chain ending in Claude Code's interactive line starts");
  assert.strictEqual(discordRefusal([headless]), undefined);
  assert.strictEqual(discordRefusal(['agy -p "/gurita:derive-tasks --mission <path>" --model "gemini-4-argon" --effort high;']), undefined, 'a headless Antigravity line starts');
  assert.strictEqual(discordRefusal(["codex exec '$gurita:derive-tasks --mission <path>' -m \"gpt-5.5\";"]), undefined, 'a headless Codex line starts');
  assert.strictEqual(discordRefusal([]), undefined, 'an action running no lines, the task run, is never refused here');
});
