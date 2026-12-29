import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { BUTTON_LINES, BUTTON_OWN_TEXT, BUTTON_SHIPPED_TEXT, CANCEL_PANEL, close, closeStartingRuns, context, created, git, hooks, INPUT_VIEW_TYPE, inputBoxes, inputPanels, openWindow, packaged, pageAfter, pane, panels, posted, postedButtons, postedVariants, project, SELECTION_QUESTIONS, send, settingsWindow, showSettings, typedValues, variantRows, windowPosted, workspace, workspaceState } from './paneEditor';

// The mission windows and the Settings window over the stub of `paneEditor.ts`, here what a click
// asks the person for before its run starts, the question of Ask in mission context and the input
// panel.

/** Missions no earlier test holds a run for, each starting at most one run in the Ask in mission context test. */
const TAU = 'pkg/mission_tau/';
const KOPPA = 'mission_koppa/';

test('the Ask in mission context button asks for a required question, refusing an empty one, and starts the variant its dropdown stands on with the question as GURITA_QUESTION', async () => {
  const home = process.env.HOME;
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  process.env.HOME = fakeHome;
  try {
    const root = project(TAU, KOPPA);
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), BUTTON_SHIPPED_TEXT);
    fs.writeFileSync(path.join(files, 'recipes.md'), BUTTON_OWN_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    packaged.set('runner.py', path.join(__dirname, '..', '..', 'runner.py'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    /** Sends `message` and returns the Ask in mission context entry of the next page message the window of `mission` is posted after it. */
    const askAfter = async (message: unknown, mission: string) => {
      const from = openWindow(mission).posts.length;
      send(message);
      return postedButtons(await windowPosted(mission, 'page', from)).askMission;
    };
    /** Sends an Ask click on the page of `mission` with `values` queued for its input boxes, and returns the terminal it starts, or none, and the boxes it showed. */
    const click = async (mission: string, variant: unknown, values: string[]) => {
      const count = created.length;
      const boxes = inputBoxes.length;
      typedValues.length = 0;
      typedValues.push(...values);
      send({ type: 'askButton', mission, variant });
      for (let attempt = 0; attempt < 50 && created.length === count; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      typedValues.length = 0;
      return { terminal: created.length === count ? undefined : created[created.length - 1], boxes: inputBoxes.slice(boxes) };
    };
    openWindow(KOPPA);

    let entry = await askAfter({ type: 'refresh' }, TAU);
    assert.deepStrictEqual(
      entry,
      {
        state: 'offered',
        lines: [BUTTON_LINES.askMission],
        variants: [{ name: 'default', own: false, isDefault: true }, { name: 'Sonnet', own: true }],
        selected: 0,
        conversation: true,
      },
      'the button is posted with its dropdown offering the shipped and the own variant, standing on the shipped default, marked a conversation',
    );

    // The Settings window lists its recipe as a fixed-name button recipe.
    const from = posted.length;
    await showSettings();
    const listed = variantRows(await postedVariants(from)).find(([name]) => name === 'discuss-in-mission-context');
    assert.deepStrictEqual(listed, ['discuss-in-mission-context', true, ['default (shipped) *', 'Sonnet (own)'], []]);
    close(settingsWindow.SETTINGS_VIEW_TYPE);

    // A question box dismissed with Escape starts nothing.
    let run = await click(TAU, 'default', []);
    assert.strictEqual(run.boxes.length, 1, 'one input box asks for the question');
    assert.strictEqual(run.terminal, undefined, 'a dismissed box starts nothing');

    // A click asks for the question in one input box, which refuses an empty entry, and runs the line with the question as its session variable.
    run = await click(TAU, 'default', ['Why is the pane split in two?']);
    assert.strictEqual(run.boxes.length, 1, 'one input box asks for the question');
    const box = run.boxes[0];
    assert.strictEqual(box.prompt, 'The question, answered in the context of this mission');
    assert.ok(box.validateInput !== undefined);
    assert.strictEqual(box.validateInput(''), 'Type a value, or press Escape to start nothing.', 'an empty question is refused');
    assert.strictEqual(box.validateInput('   '), 'Type a value, or press Escape to start nothing.', 'and so is a blank one');
    assert.strictEqual(box.validateInput('Why?'), undefined);
    assert.ok(run.terminal !== undefined, 'the click starts a run');
    assert.ok(
      run.terminal.args.join(' ').includes(' chain --close-when-finished -- claude "/gurita:discuss-in-mission-context --mission ${GURITA_PATH} ${GURITA_QUESTION}" --model "fable" --effort high; # interactive'),
      `the run's line is the interactive line of the variant selected, its placeholders written as session variables: ${run.terminal.args.join(' ')}`,
    );
    assert.strictEqual(run.terminal.env?.GURITA_PATH, TAU);
    assert.strictEqual(run.terminal.env?.GURITA_QUESTION, 'Why is the pane split in two?', 'the question reaches the line only as GURITA_QUESTION');

    // The dropdown's selection is remembered for the button on its mission alone, and a click then runs that variant.
    entry = await askAfter({ type: 'selectButtonVariant', button: 'askMission', mission: KOPPA, variant: 'Sonnet' }, KOPPA);
    assert.ok(entry.state === 'offered');
    assert.strictEqual(entry.selected, 1);
    assert.deepStrictEqual(entry.lines, [BUTTON_OWN_TEXT.split('\n').find((line) => line.startsWith('claude "/gurita:discuss-in-mission-context'))]);
    assert.deepStrictEqual(workspaceState.get('gurita.variantSelections'), { [KOPPA]: { 'discuss-in-mission-context': 'Sonnet' } });
    run = await click(KOPPA, 'default', ['Why?']);
    assert.strictEqual(run.terminal, undefined, 'a variant the button was not posted standing on starts nothing');
    assert.strictEqual(run.boxes.length, 0, 'nor asks for the question');
    run = await click(KOPPA, 'Sonnet', ['Why?']);
    assert.ok(run.terminal !== undefined);
    assert.ok(
      run.terminal.args.join(' ').includes(' chain --close-when-finished -- claude "/gurita:discuss-in-mission-context --mission ${GURITA_PATH} ${GURITA_QUESTION}" --model "sonnet" --effort medium; # interactive'),
      run.terminal.args.join(' '),
    );
    assert.strictEqual(run.terminal.env?.GURITA_QUESTION, 'Why?');
    assert.strictEqual(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    process.env.HOME = home;
  }
});

/** Missions no earlier test holds a run for, each starting at most one run in the input panel test. */
const ANSWERED = 'pkg/mission_answered/';
const ISSUED = 'mission_issued/';
const NOTED = 'pkg/mission_noted/';
const BY_HAND = 'mission_by_hand/';

test('the answer text, the goal, and the issue description are asked for in one input panel, an editor tab resolving on Run and starting nothing when cancelled or closed, while the idea\'s path and the note stay in input boxes', async () => {
  const home = process.env.HOME;
  process.env.HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-home-'));
  try {
    const missions = [ANSWERED, ISSUED, NOTED, BY_HAND];
    const root = project(...missions);
    for (const mission of missions) {
      fs.writeFileSync(path.join(root, mission, 'open_questions.xml'), SELECTION_QUESTIONS);
    }
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'Questions');
    const files = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-pane-recipes-'));
    fs.writeFileSync(path.join(files, 'shipped_recipes.md'), BUTTON_SHIPPED_TEXT);
    packaged.set('bundled/missions.py', path.join(__dirname, '..', '..', '..', 'core', 'tools', 'missions.py'));
    packaged.set('bundled/shipped_recipes.md', path.join(files, 'shipped_recipes.md'));
    packaged.set('runner.py', path.join(__dirname, '..', '..', 'runner.py'));
    workspace.folders = [{ uri: { fsPath: root } }];
    workspace.settings = { ownRecipesFile: path.join(files, 'recipes.md') };
    workspaceState.clear();
    for (const mission of missions) {
      openWindow(mission);
    }
    await pageAfter({ type: 'refresh' }, ANSWERED);
    pane.startingOffers(context);

    /** The input panels the extension created beyond its first `from`. */
    const inputPanelsFrom = (from: number) => panels.slice(from).filter((each) => each.viewType === INPUT_VIEW_TYPE);
    /**
     * Starts `click` with `values` queued for its panels and boxes, and returns the terminal it
     * starts, or none, and the panels and boxes it opened, the panels as the stub's editor answered them.
     */
    const ask = async (click: () => void, values: string[]) => {
      const count = created.length;
      const panelCount = panels.length;
      const answeredCount = inputPanels.length;
      const boxCount = inputBoxes.length;
      typedValues.length = 0;
      typedValues.push(...values);
      click();
      for (let attempt = 0; attempt < 40 && created.length === count; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      typedValues.length = 0;
      return {
        terminal: created.length === count ? undefined : created[created.length - 1],
        panels: inputPanelsFrom(panelCount),
        answered: inputPanels.slice(answeredCount),
        boxes: inputBoxes.slice(boxCount).map((box) => box.prompt),
      };
    };
    const answer = () => send({ type: 'questionButton', button: 'answerQuestion', mission: ANSWERED, question: 'Pane Layout', variant: 'default' });

    // The answer text: a panel cancelled, then one closed, starts nothing; one Run resolves the text, line breaks included.
    let run = await ask(answer, [CANCEL_PANEL]);
    assert.deepStrictEqual(run.answered, [{ title: 'Gurita: Answer', prompt: 'The answer, recorded as the decision' }], 'one panel asks for the answer text, its page posted the prompt');
    assert.deepStrictEqual(run.boxes, [], 'and no input box');
    assert.strictEqual(run.terminal, undefined, 'a panel cancelled starts nothing');
    assert.strictEqual(run.panels[0].dispose, undefined, 'and is closed');
    assert.match(run.panels[0].html, /<script [^>]*input\.js/, "the panel loads the input page's script");
    assert.doesNotMatch(run.panels[0].html, /page\.js|settings\.js/, 'and no other');
    run = await ask(answer, []);
    assert.strictEqual(run.panels.length, 1);
    assert.strictEqual(run.terminal, undefined, 'a panel whose tab is closed starts nothing');
    run = await ask(answer, ['Keep the layout.\n\nIt reads well.']);
    assert.ok(run.terminal !== undefined, 'Run starts the run');
    assert.strictEqual(run.panels[0].dispose, undefined, 'and closes the panel');
    assert.strictEqual(run.terminal.env?.GURITA_ANSWER_TEXT, 'Keep the layout.\n\nIt reads well.', 'the text reaches the line as typed, as its session variable');
    assert.ok(run.terminal.args.join(' ').includes('answer-open-question --mission ${GURITA_PATH} ${GURITA_SHORT_TITLE}. ${GURITA_ANSWER_TEXT}"'));

    // The issue description: cancelled, closed, and resolved.
    const issue = () => send({ type: 'taskButton', mission: ISSUED, variant: 'default' });
    run = await ask(issue, [CANCEL_PANEL]);
    assert.deepStrictEqual(run.answered, [{ title: 'Gurita: Issue', prompt: 'The issue, to be clarified into tasks for this mission' }]);
    assert.strictEqual(run.terminal, undefined);
    run = await ask(issue, []);
    assert.strictEqual(run.terminal, undefined);
    run = await ask(issue, ['The pane jumps.\nIt should not.']);
    assert.deepStrictEqual(run.boxes, []);
    assert.strictEqual(run.terminal?.env?.GURITA_ISSUE_DESCRIPTION, 'The pane jumps.\nIt should not.');

    // The idea, on New idea, typed into the panel.
    const newIdea = () => void pane.runStartingRow(context, 'discussGoal');
    run = await ask(newIdea, [CANCEL_PANEL]);
    assert.deepStrictEqual(run.answered, [{ title: 'Gurita: Idea', prompt: 'The idea, what you want done, however rough' }]);
    assert.strictEqual(run.terminal, undefined);
    run = await ask(newIdea, []);
    assert.strictEqual(run.terminal, undefined);
    run = await ask(newIdea, ['Ship it.\nSoon.']);
    assert.strictEqual(run.terminal?.env?.GURITA_IDEA_DESCRIPTION, 'Ship it.\nSoon.');
    closeStartingRuns();

    // The discussion note stays in an input box, and opens no panel.
    run = await ask(() => send({ type: 'questionButton', button: 'discussQuestion', mission: NOTED, question: 'Pane Layout', variant: 'default' }), ['A note']);
    assert.deepStrictEqual(run.panels, []);
    assert.deepStrictEqual(run.boxes, ['An optional note for the discussion, carried after the Short Title; leave it empty for none']);
    assert.ok(run.terminal !== undefined);

    // Driven by hand: a Run with nothing but blanks, or with no text, resolves nothing and keeps the panel open, its ready message answered each time with the prompt.
    hooks.answerPanels = false;
    const count = created.length;
    const panelCount = panels.length;
    send({ type: 'questionButton', button: 'answerQuestion', mission: BY_HAND, question: 'Pane Layout', variant: 'default' });
    for (let attempt = 0; attempt < 200 && inputPanelsFrom(panelCount).length === 0; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    const [byHand] = inputPanelsFrom(panelCount);
    assert.ok(byHand?.receive !== undefined, 'the panel listens to its page');
    byHand.receive({ type: 'ready' });
    byHand.receive({ type: 'ready' });
    assert.deepStrictEqual(
      byHand.posts,
      [{ type: 'input', prompt: 'The answer, recorded as the decision' }, { type: 'input', prompt: 'The answer, recorded as the decision' }],
      'every ready message, a page loaded again included, is answered with the prompt',
    );
    byHand.receive({ type: 'run', value: ' \n ' });
    byHand.receive({ type: 'run' });
    byHand.receive({ type: 'run', value: ['text'] });
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.strictEqual(created.length, count, 'a blank, missing, or non-text value starts nothing');
    assert.ok(byHand.dispose !== undefined, 'and leaves the panel open');
    byHand.receive({ type: 'run', value: 'Drop it.' });
    for (let attempt = 0; attempt < 200 && created.length === count; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    assert.strictEqual(created.length, count + 1);
    assert.strictEqual(created[created.length - 1].env?.GURITA_ANSWER_TEXT, 'Drop it.');
    assert.strictEqual(byHand.dispose, undefined, 'Run closes the panel');
    assert.strictEqual(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }), '', "nothing is written into the project's tree");
  } finally {
    hooks.answerPanels = true;
    process.env.HOME = home;
  }
});
