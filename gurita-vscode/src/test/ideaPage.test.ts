import { test } from 'node:test';
import * as assert from 'node:assert';
import { FakeElement, FakeText, Page, loadScript, stylesheetRules } from './fakePage';

// An idea's window's page script, compiled as the window loads it after the text renderer, run
// against the small stand-in for the DOM in `fakePage.ts`, so the drawn page can be walked and its
// posts read.

const IDEA = 'ideas/guide/';
const DECISIONS = 'Decisions to be made during delivery';

const question = (title: string, samples: string[] = []) => ({ title, text: `The \`text\` of ${title}.`, samples });
const decision = (identifier: string) => ({ identifier, text: `What ${identifier} is.` });
const read = (content: unknown) => ({ state: 'read', content });
const failed = (message: string) => ({ state: 'failed', message });

const offered = (line: string, variants: string[] = ['default'], selected = 0) => ({
  state: 'offered',
  lines: [line],
  variants: variants.map((name, index) => ({ name, own: false, ...(index === 0 ? { isDefault: true } : {}) })),
  selected,
});
/** What the extension posts for the five buttons, each one's first variant its default, the review pass offering two variants and standing on the second. */
const BUTTONS = {
  reviewIdea: offered('claude review', ['default', 'quick'], 1),
  askIdea: offered('claude ask'),
  promoteIdea: offered('claude promote'),
  inputIdeaQuestion: offered('claude input'),
  inputIdeaDecision: offered('claude decide'),
};

/** The answer the extension posts for the idea, its parts as `parts` changes them. */
function answer(parts: Record<string, unknown> = {}): unknown {
  return {
    type: 'idea',
    idea: {
      path: IDEA,
      title: 'A guide',
      file: `${IDEA}idea.md`,
      status: { text: 'No review recorded', detail: 'A hint.' },
      goal: read('Write a `guide`.\n\n- For newcomers'),
      questions: read([question('One', ['A newcomer', 'A <b>maintainer</b>']), question('Two'), question('Three')]),
      decisions: read([decision('Page order'), decision('File format')]),
      ...(parts.handover === undefined ? { buttons: BUTTONS } : {}),
      ...parts,
    },
  };
}

function load(parts?: Record<string, unknown>, now?: () => number): Page {
  const page = loadScript('idea.js', undefined, now === undefined ? {} : { now });
  page.send(answer(parts));
  return page;
}

function parts(page: Page, name: string): FakeElement[] {
  return page.root.all().filter((each) => each.has(name));
}

function part(page: Page, name: string): FakeElement {
  const found = parts(page, name);
  assert.strictEqual(found.length, 1, `one ${name} is drawn`);
  return found[0];
}

function text(node: FakeElement | FakeText): string {
  return node instanceof FakeText ? node.textContent : node.children.length > 0 ? node.children.map(text).join('') : node.textContent;
}

function press(page: Page, label: string): void {
  const found = page.root.all().filter((each) => each.tagName === 'button' && text(each) === label);
  assert.strictEqual(found.length, 1, `one button ${label}`);
  assert.strictEqual(found[0].disabled, false, `${label} is enabled`);
  found[0].click();
}

function buttons(page: Page): string[] {
  return page.root.all().filter((each) => each.tagName === 'button').map(text);
}

/** The Short Title on the one card drawn. */
function shownQuestion(page: Page): string {
  return text(part(page, 'short-title'));
}

/** The identifiers on the decision cards drawn, in order. */
function decisions(page: Page): string[] {
  return parts(page, 'decision-identifier').map(text);
}

/** The identifiers on the decision cards brought into view since they were drawn. */
function broughtIntoView(page: Page): string[] {
  return parts(page, 'decision')
    .filter((each) => each.scrolledTo)
    .map((each) => text(each.all().find((node) => node.has('decision-identifier')) as FakeElement));
}

test('the page posts ready on loading, saying the idea is being read until it is answered', () => {
  const page = loadScript('idea.js');
  assert.deepStrictEqual(page.posted, [{ type: 'ready' }]);
  assert.deepStrictEqual(page.root.children.map(text), ['Reading the idea…']);
  page.send({ type: 'other' });
  assert.deepStrictEqual(page.root.children.map(text), ['Reading the idea…']);
});

test("the page opens on the idea's title, path, and status, the goal hidden behind Show goal, which turns into Hide goal", () => {
  const page = load();
  assert.strictEqual(text(part(page, 'idea-title')), 'A guide');
  assert.strictEqual(text(part(page, 'idea-facts')), `${IDEA} · No review recorded`);
  assert.strictEqual(part(page, 'idea-status').title, 'A hint.');
  assert.deepStrictEqual(parts(page, 'goal'), []);
  press(page, 'Show goal');
  const goal = part(page, 'goal');
  assert.deepStrictEqual(goal.children.map((each) => (each as FakeElement).tagName), ['p', 'ul'], 'drawn by the text renderer');
  assert.strictEqual(text(goal), 'Write a guide.For newcomers');
  page.send(answer());
  assert.strictEqual(parts(page, 'goal').length, 1, 'it stays shown through a redraw');
  press(page, 'Hide goal');
  assert.deepStrictEqual(parts(page, 'goal'), []);
  assert.ok(buttons(page).includes('Show goal'));
  assert.deepStrictEqual(page.posted, [{ type: 'ready' }], 'the control posts nothing');
});

/** The page as its window creates it again, its tab shown again or its window restored, given back the state `page` saved last. */
function recreated(page: Page): Page {
  const again = loadScript('idea.js', undefined, { state: page.saved[page.saved.length - 1] });
  again.send(answer());
  return again;
}

test('a shown goal is kept through a re-created page, as a hidden one is, and is hidden in a window opened afresh', () => {
  const page = load();
  press(page, 'Show goal');
  const again = recreated(page);
  assert.strictEqual(parts(again, 'goal').length, 1, 'a page re-created shows the goal again');
  press(again, 'Hide goal');
  const hidden = recreated(again);
  assert.deepStrictEqual(parts(hidden, 'goal'), [], 'and hides it again once it was hidden');
  assert.ok(buttons(hidden).includes('Show goal'));
  assert.deepStrictEqual(parts(load(), 'goal'), [], 'a window opened afresh opens with the goal hidden');
});

test('Open idea.md posts the idea, whatever its parts read as', () => {
  const page = load({ goal: failed('x'), questions: failed('x'), decisions: failed('x') });
  press(page, 'Open idea.md');
  assert.deepStrictEqual(page.posted.slice(1), [{ type: 'openDocument', idea: IDEA }]);
});

test('the open questions are drawn as cards, one at a time, stepped by the pager and the arrow keys', () => {
  const page = load();
  assert.strictEqual(shownQuestion(page), 'One');
  assert.strictEqual(text(part(page, 'idea-text')), 'The text of One.');
  assert.deepStrictEqual(parts(page, 'sample').map((each) => text(each.children[0])), ['A newcomer', 'A <b>maintainer</b>'], 'markup is drawn as text');
  assert.strictEqual(text(part(page, 'counter')), '1 / 3');
  assert.ok(page.root.all().filter((each) => ['First', 'Previous'].includes(text(each)) && each.tagName === 'button').every((each) => each.disabled));
  press(page, 'Next');
  assert.strictEqual(shownQuestion(page), 'Two');
  assert.deepStrictEqual(parts(page, 'samples'), [], 'a question with none draws no samples');
  page.key('ArrowRight');
  assert.strictEqual(shownQuestion(page), 'Three');
  page.key('ArrowRight');
  assert.strictEqual(shownQuestion(page), 'Three');
  page.key('ArrowLeft');
  assert.strictEqual(shownQuestion(page), 'Two');
  press(page, 'First');
  assert.strictEqual(shownQuestion(page), 'One');
});

test('a redraw keeps the question shown by its Short Title, else its place in the list', () => {
  const page = load();
  press(page, 'Next');
  page.send(answer({ questions: read([question('Zero'), question('One'), question('Two')]) }));
  assert.strictEqual(shownQuestion(page), 'Two');
  page.send(answer({ questions: read([question('Zero'), question('One')]) }));
  assert.strictEqual(shownQuestion(page), 'One', 'the place is clamped to the last');
  page.send(answer({ questions: read([]) }));
  assert.ok(text(page.root).includes('No open question.'));
});

test('the decisions stand in a sub tab of their own, every one a card with nothing to select', () => {
  const page = load();
  const tabs = parts(page, 'pane-tab');
  assert.deepStrictEqual(tabs.map(text), ['Open questions (3)', `${DECISIONS} (2)`]);
  assert.deepStrictEqual(tabs.map((each) => each.getAttribute('aria-selected')), ['true', 'false']);
  assert.deepStrictEqual(parts(page, 'decision'), []);
  press(page, `${DECISIONS} (2)`);
  assert.deepStrictEqual(parts(page, 'idea-question'), [], "only the selected pane's content is drawn");
  const cards = parts(page, 'card');
  assert.deepStrictEqual(cards, parts(page, 'decision'));
  assert.deepStrictEqual(cards.map(text), ['Page orderGive inputdefaultdefault (default)\u2699\uFE0EWhat Page order is.', 'File formatGive inputdefaultdefault (default)\u2699\uFE0EWhat File format is.']);
  assert.ok(page.root.all().every((each) => each.tagName !== 'input' && each.getAttribute('role') !== 'radiogroup'));
  page.key('ArrowRight');
  press(page, 'Open questions (3)');
  assert.strictEqual(shownQuestion(page), 'One', 'the arrow keys step the questions only while they are shown');
  press(page, `${DECISIONS} (2)`);

  page.send(answer({ decisions: read([decision('File format'), decision('Page order'), decision('Tone')]) }));
  assert.deepStrictEqual(decisions(page), ['File format', 'Page order', 'Tone'], 'the sub tab is kept through a redraw');
  page.send(answer({ decisions: read([]) }));
  assert.ok(text(page.root).includes('No decision to be made during delivery is listed.'));
});

test('a part that did not read is replaced in its pane by a notice naming the file and the departure, the others drawn', () => {
  const page = load({ questions: failed('idea.md: the question "One" stands twice') });
  const notice = part(page, 'notice');
  assert.strictEqual(text(notice), `The open questions could not be read from ${IDEA}idea.md.idea.md: the question "One" stands twice`);
  assert.deepStrictEqual(parts(page, 'pane-tab').map(text), ['Open questions', `${DECISIONS} (2)`]);
  page.key('ArrowRight');
  press(page, 'Show goal');
  assert.strictEqual(text(part(page, 'goal')), 'Write a guide.For newcomers');
  press(page, `${DECISIONS} (2)`);
  assert.deepStrictEqual(parts(page, 'notice'), []);
  assert.deepStrictEqual(decisions(page), ['Page order', 'File format']);

  page.send(answer({ decisions: failed('idea.md: no identifier'), goal: failed('idea.md: no goal') }));
  assert.deepStrictEqual(parts(page, 'notice').map(text), [
    `The goal could not be read from ${IDEA}idea.md.idea.md: no goal`,
    `The decisions to be made during delivery could not be read from ${IDEA}idea.md.idea.md: no identifier`,
  ]);
  press(page, 'Open questions (3)');
  assert.strictEqual(shownQuestion(page), 'One');
});

test('a handed-over idea says so and names its mission, Open mission standing only while it is live, with what is left still listed', () => {
  const page = load({ handover: { mission: 'docs/mission_guide/', live: true } });
  assert.ok(text(part(page, 'handover')).startsWith('This idea was handed over as the mission docs/mission_guide/.'));
  assert.strictEqual(shownQuestion(page), 'One');
  press(page, 'Open mission');
  assert.deepStrictEqual(page.posted.slice(1), [{ type: 'openMission', idea: IDEA }]);
  page.send(answer({ handover: { mission: 'docs/mission_guide/', live: false } }));
  assert.ok(!buttons(page).includes('Open mission'));
  page.send(answer({ handover: { live: false } }));
  assert.strictEqual(text(part(page, 'handover')), 'This idea was handed over.');
  page.send(answer());
  assert.deepStrictEqual(parts(page, 'handover'), []);
});

test('the failure and the notice of an idea no longer found replace the whole page, the next answer drawing it again with its goal as it was left', () => {
  const page = load();
  press(page, 'Show goal');
  page.send({ type: 'ideasFailure', cause: 'no git' });
  assert.strictEqual(text(page.root), 'The ideas could not be read.no git');
  page.key('ArrowRight');
  page.send({ type: 'ideaNotFound', path: IDEA });
  assert.strictEqual(text(page.root), `No idea stands here any longer: ${IDEA}`);
  assert.deepStrictEqual(buttons(page), []);
  page.send(answer());
  assert.strictEqual(shownQuestion(page), 'One');
  assert.strictEqual(parts(page, 'goal').length, 1);

  const again = loadScript('idea.js', undefined, { state: page.saved[page.saved.length - 1] });
  again.send({ type: 'ideasFailure', cause: 'no git' });
  again.send(answer());
  assert.strictEqual(parts(again, 'goal').length, 1, 'a page re-created keeps it through a failed first read');
});

/** The button labelled `label` drawn within `node`, by its name's own element, its variant's name beside it. */
function action(node: FakeElement, label: string): FakeElement {
  const found = node.all().filter((each) => each.tagName === 'button' && each.has('action') && text(each.children[0]) === label);
  assert.strictEqual(found.length, 1, `one button ${label}`);
  return found[0];
}

const SAMPLE_LABEL = 'Give input from this sample';

/** Whether `each` is a settings jump, the gear beside a button that opens the Settings window on its recipe. */
function isJump(each: FakeElement): boolean {
  return each.has('settings-jump');
}

function selects(node: FakeElement): FakeElement[] {
  return node.all().filter((each) => each.tagName === 'select');
}

test('the Actions list holds exactly the three idea-wide actions, each with its variants beside it, a click posting the variant shown', () => {
  const page = load();
  const rows = parts(page, 'idea-action');
  assert.deepStrictEqual(
    rows.map((row) => text(row.all().find((each) => each.has('recipe-name')) as FakeElement)),
    ['Review idea', 'Ask in idea context', 'Promote to mission'],
  );
  assert.deepStrictEqual(rows.map((row) => selects(row).length), [1, 1, 1]);
  const review = action(page.root, 'Review idea');
  assert.strictEqual(review.title, 'Review idea\nquick\nclaude review', 'both names in full above the lines');
  assert.strictEqual(text(review), 'Review ideaquick');
  review.click();
  action(page.root, 'Ask in idea context').click();
  action(page.root, 'Promote to mission').click();
  selects(rows[0])[0].change('0');
  assert.deepStrictEqual(page.posted.slice(1), [
    { type: 'runButton', idea: IDEA, button: 'reviewIdea', variant: 'quick' },
    { type: 'runButton', idea: IDEA, button: 'askIdea', variant: 'default' },
    { type: 'runButton', idea: IDEA, button: 'promoteIdea', variant: 'default' },
    { type: 'selectVariant', idea: IDEA, button: 'reviewIdea', variant: 'default' },
  ]);
});

test("the Actions list's buttons take the one width and height of the shared stylesheet rule, a card's keeping to its text and its lines alone in its hover text", () => {
  const sized = stylesheetRules().filter((rule) => rule.selectors.includes('.recipe-list button.action'));
  assert.strictEqual(sized.length, 1);
  assert.deepStrictEqual([sized[0].declarations.get('width'), sized[0].declarations.get('height')], ['20em', '3.2em']);
  const page = load();
  const listed = part(page, 'recipe-list').all().filter((each) => each.tagName === 'button' && !isJump(each));
  assert.deepStrictEqual(listed.map((each) => [text(each.children[0]), each.has('action'), each.style.width]), [
    ['Review idea', true, undefined],
    ['Ask in idea context', true, undefined],
    ['Promote to mission', true, undefined],
  ]);
  for (const each of listed) {
    assert.deepStrictEqual(each.children.map((child) => (child as FakeElement).className), ['recipe-name', 'recipe-variant-name'], 'one line each');
  }
  const input = action(part(page, 'card'), 'Give input');
  assert.ok(!listed.includes(input));
  assert.strictEqual(input.title, 'claude input');
  press(page, `${DECISIONS} (2)`);
  assert.strictEqual(action(parts(page, 'decision')[0], 'Give input').title, 'claude decide');
});

test("the default's entry alone is marked (default) in every button's dropdown, the button showing the bare name", () => {
  /** An entry standing on its first variant, the one at `standing` the recipe's default, none when undefined. */
  const entry = (standing?: number) => ({
    ...offered('claude run'),
    variants: ['opus high', 'quick'].map((name, index) => ({ name, own: false, ...(index === standing ? { isDefault: true } : {}) })),
  });
  const drawn = (standing?: number) => {
    const page = load({ buttons: Object.fromEntries(Object.keys(BUTTONS).map((key) => [key, entry(standing)])) });
    const read = () => page.root.all().filter((each) => each.has('recipe-entry')).map((each) => [
      ...each.all().filter((node) => node.has('recipe-name') || node.has('recipe-variant-name')).map(text),
      selects(each)[0].children.map(text),
    ]);
    const questions = read();
    press(page, `${DECISIONS} (2)`);
    return [...questions, ...read().slice(3)];
  };
  const labels = ['Review idea', 'Ask in idea context', 'Promote to mission', 'Give input', SAMPLE_LABEL, SAMPLE_LABEL, 'Give input', 'Give input'];
  const expected = (marked: string[]) => labels.map((label) => [label, 'opus high', marked]);
  assert.deepStrictEqual(drawn(0), expected(['opus high (default)', 'quick']));
  assert.deepStrictEqual(drawn(1), expected(['opus high', 'quick (default)']), 'a default picked in the Settings window, not the variant selected');
  assert.deepStrictEqual(drawn(), expected(['opus high', 'quick']), 'none while the default is not offered');
});

test('the line on the questions a promotion leaves unanswered stands beside the promotion alone, only while the extension posts it', () => {
  const page = load({ promotionNotice: '3 open questions stand: a promotion leaves them unanswered.' });
  const rows = parts(page, 'idea-action');
  assert.deepStrictEqual(rows.map((row) => row.all().filter((each) => each.has('promotion-notice')).map(text)), [[], [], ['3 open questions stand: a promotion leaves them unanswered.']]);
  page.send(answer());
  assert.deepStrictEqual(parts(page, 'promotion-notice'), []);
});

test("a question's card carries Give input in its head, posting its Short Title, and the same group beneath each sample, posting that sample too", () => {
  const page = load();
  const card = part(page, 'card');
  assert.deepStrictEqual(card.all().filter((each) => each.tagName === 'button' && !isJump(each)).map((each) => text(each.children[0])), ['Give input', SAMPLE_LABEL, SAMPLE_LABEL]);
  const samples = parts(page, 'sample');
  for (const sample of samples) {
    const [group] = sample.all().filter((each) => each.has('recipe-entry'));
    assert.deepStrictEqual((group.children as FakeElement[]).map((each) => (isJump(each) ? 'jump' : each.tagName)), ['button', 'select', 'jump']);
    assert.strictEqual(text(group.children[0]), `${SAMPLE_LABEL}default`, "the button shows the selected variant's name");
    assert.deepStrictEqual([(group.children[0] as FakeElement).title, (group.children[1] as FakeElement).title], ['claude input', 'The variant of Give input']);
  }
  action(card, 'Give input').click();
  action(samples[1], SAMPLE_LABEL).click();
  action(samples[0], SAMPLE_LABEL).click();
  press(page, 'Next');
  assert.strictEqual(parts(page, 'sample-actions').length, 0, 'a question with no sample has the one button');
  action(part(page, 'card'), 'Give input').click();
  assert.deepStrictEqual(page.posted.slice(1), [
    { type: 'runButton', idea: IDEA, button: 'inputIdeaQuestion', variant: 'default', on: 'One' },
    { type: 'runButton', idea: IDEA, button: 'inputIdeaQuestion', variant: 'default', on: 'One', sample: 'A <b>maintainer</b>' },
    { type: 'runButton', idea: IDEA, button: 'inputIdeaQuestion', variant: 'default', on: 'One', sample: 'A newcomer' },
    { type: 'runButton', idea: IDEA, button: 'inputIdeaQuestion', variant: 'default', on: 'Two' },
  ]);
});

test('every sample stands on the one selection of Give input, a pick on any of them moving Give input and every other sample', () => {
  const inputs = (selected: number) => ({ buttons: { ...BUTTONS, inputIdeaQuestion: offered('claude input', ['default', 'quick'], selected) } });
  const page = load(inputs(0));
  const card = () => part(page, 'card');
  const standing = () => card().all().filter((each) => each.has('recipe-entry')).map((each) => [text(each.children[0]), ...selects(each)[0].children.filter((node) => (node as FakeElement).selected).map(text)]);
  const all = (variant: string, marked: string) => ['Give input', SAMPLE_LABEL, SAMPLE_LABEL].map((label) => [`${label}${variant}`, marked]);
  assert.deepStrictEqual(standing(), all('default', 'default (default)'));
  selects(parts(page, 'sample')[1])[0].change('1');
  selects(parts(page, 'sample')[0])[0].change('1');
  selects(card())[0].change('1');
  const pick = { type: 'selectVariant', idea: IDEA, button: 'inputIdeaQuestion', variant: 'quick' };
  assert.deepStrictEqual(page.posted.slice(1), [pick, pick, pick], 'every pick is the one of Give input, naming no sample');

  page.activate(selects(parts(page, 'sample')[1])[0]);
  page.send(answer(inputs(1)));
  assert.deepStrictEqual(standing(), all('quick', 'quick'));
  assert.deepStrictEqual(selects(card()).map((each) => each.focused), [false, false, true], 'the focus returns to the dropdown of its own sample');
});

test("every decision's card carries Give input and its dropdown, posting its own identifier, every dropdown standing on the one pick", () => {
  const inputs = (selected: number) => ({ buttons: { ...BUTTONS, inputIdeaDecision: offered('claude decide', ['default', 'quick'], selected) } });
  const page = load(inputs(0));
  press(page, `${DECISIONS} (2)`);
  const cards = () => parts(page, 'decision');
  /** On each card, the variant its one button shows and the entry its one dropdown stands on. */
  const standing = () =>
    cards().map((card) => {
      assert.strictEqual(card.all().filter((node) => node.tagName === 'button' && !isJump(node)).length, 1);
      assert.strictEqual(selects(card).length, 1);
      return [text(action(card, 'Give input')), ...selects(card)[0].all().filter((node) => node.selected).map(text)];
    });
  assert.deepStrictEqual(standing(), [['Give inputdefault', 'default (default)'], ['Give inputdefault', 'default (default)']]);
  action(cards()[1], 'Give input').click();
  action(cards()[0], 'Give input').click();
  selects(cards()[1])[0].change('1');
  assert.deepStrictEqual(page.posted.slice(1), [
    { type: 'runButton', idea: IDEA, button: 'inputIdeaDecision', variant: 'default', on: 'File format' },
    { type: 'runButton', idea: IDEA, button: 'inputIdeaDecision', variant: 'default', on: 'Page order' },
    { type: 'selectVariant', idea: IDEA, button: 'inputIdeaDecision', variant: 'quick' },
  ]);

  page.activate(selects(cards()[1])[0]);
  page.send(answer(inputs(1)));
  assert.deepStrictEqual(standing(), [['Give inputquick', 'quick'], ['Give inputquick', 'quick']], 'a pick on one card stands on every card');
  assert.deepStrictEqual(cards().map((card) => selects(card)[0].focused), [false, true], 'the focus returns to the dropdown of its own card');
});

test('the decision whose Give input was clicked last is saved as the click is posted, and a page re-created brings its card into view once', () => {
  const page = load();
  press(page, `${DECISIONS} (2)`);
  const kept = (of: Page) => (of.saved[of.saved.length - 1] as { places: Record<string, unknown> }).places.decisions;
  assert.strictEqual(kept(page), undefined, 'nothing is kept before any click');
  selects(parts(page, 'decision')[1])[0].change('0');
  page.send(answer());
  assert.strictEqual(kept(page), undefined, 'a pick in a dropdown is no click on Give input');
  const drawn = parts(page, 'decision');
  action(drawn[1], 'Give input').click();
  assert.deepStrictEqual(kept(page), { name: 'File format', index: 1 });
  assert.deepStrictEqual(parts(page, 'decision'), drawn, 'the click redraws nothing');
  const state = page.saved[page.saved.length - 1];

  page.scroll(240);
  page.send(answer());
  assert.deepStrictEqual(broughtIntoView(page), [], 'a redraw jumps to no card');
  assert.strictEqual(page.scrolled[page.scrolled.length - 1], 240, 'it keeps the scroll position');
  const looks = new Set(parts(page, 'decision').map((each) => each.className));
  assert.strictEqual(looks.size, 1, 'the card carries no mark');

  const recreate = (left: unknown, listed: string[]): Page => {
    const again = loadScript('idea.js', undefined, { state: left });
    again.send(answer({ decisions: read(listed.map(decision)) }));
    return again;
  };
  const again = recreate(state, ['Tone', 'Page order', 'File format']);
  assert.deepStrictEqual(broughtIntoView(again), ['File format'], 'found by its identifier');
  assert.strictEqual(new Set(parts(again, 'decision').map((each) => each.className)).size, 1);
  again.send(answer());
  assert.deepStrictEqual(broughtIntoView(again), [], 'the next redraw leaves the scroll position alone');
  assert.deepStrictEqual(kept(again), { name: 'File format', index: 1 });
  assert.deepStrictEqual(broughtIntoView(recreate(state, ['Page order', 'Tone', 'Length'])), ['Tone'], 'a gone entry falls back to its index');
  assert.deepStrictEqual(broughtIntoView(recreate(state, ['Page order'])), ['Page order'], 'clamped to the last');
  assert.deepStrictEqual(broughtIntoView(recreate({ ...(state as object), places: {} }, ['Page order', 'File format'])), [], 'with nothing kept the list opens at its top');

  const onQuestions = recreate({ ...(state as object), pane: 'questions' }, ['Page order', 'File format']);
  press(onQuestions, `${DECISIONS} (2)`);
  assert.deepStrictEqual(broughtIntoView(onQuestions), ['File format'], 'a page re-created on the questions does so once the decisions are first shown');
});

test('a button with every variant on a disabled harness is drawn disabled, and one whose recipe cannot be run shows its name alone', () => {
  const page = load({ buttons: { ...BUTTONS, reviewIdea: { state: 'disabled', cause: 'All are off.' }, askIdea: undefined } });
  const review = action(page.root, 'Review idea');
  assert.strictEqual(review.disabled, true);
  assert.match(review.title, /All are off\.$/);
  const ask = action(page.root, 'Ask in idea context');
  assert.strictEqual(ask.disabled, false);
  assert.strictEqual(text(ask), 'Ask in idea context');
  ask.click();
  assert.deepStrictEqual(page.posted.slice(1), [{ type: 'runButton', idea: IDEA, button: 'askIdea' }], 'its click reaches the extension, which tells why');
});

test("every button of the page has a settings jump after its dropdown, or after itself, whose click posts its button alone, a run going or not", () => {
  const run = { recipe: 'review-mission-idea', variant: 'default', started: 988 };
  const disabled = Object.fromEntries(Object.keys(BUTTONS).map((key) => [key, { state: 'disabled', cause: 'All are off.' }]));
  const listed = [['Review idea', 'reviewIdea'], ['Ask in idea context', 'askIdea'], ['Promote to mission', 'promoteIdea']];
  const page = load();
  for (const [state, change, dropdown] of [
    ['idle', {}, true],
    ['while a run goes', { run }, true],
    ['with every harness disabled', { buttons: disabled }, false],
    ['with no recipe that can be run', { buttons: {} }, false],
  ] as const) {
    page.send(answer(change));
    for (const [tab, onCards] of [
      ['Open questions (3)', [['Give input', 'inputIdeaQuestion'], [SAMPLE_LABEL, 'inputIdeaQuestion'], [SAMPLE_LABEL, 'inputIdeaQuestion']]],
      [`${DECISIONS} (2)`, [['Give input', 'inputIdeaDecision'], ['Give input', 'inputIdeaDecision']]],
    ] as const) {
      press(page, tab);
      const entries = parts(page, 'recipe-entry');
      const expected = [...listed, ...onCards];
      assert.strictEqual(entries.length, expected.length);
      assert.strictEqual(parts(page, 'settings-jump').length, expected.length, 'no jump stands anywhere else');
      expected.forEach(([label, key], index) => {
        const children = entries[index].children as FakeElement[];
        assert.deepStrictEqual(children.map((each) => (isJump(each) ? 'jump' : each.tagName)), dropdown ? ['button', 'select', 'jump'] : ['button', 'jump'], `${label} ${state}`);
        assert.strictEqual(text(children[0].children[0]), label);
        const jump = children[children.length - 1];
        assert.strictEqual(jump.tagName, 'button');
        assert.strictEqual(text(jump), '\u2699\uFE0E', 'a gear alone');
        assert.strictEqual(jump.title, `Open the settings of ${label === SAMPLE_LABEL ? 'Give input' : label}`, "a sample's names the entry it opens");
        assert.strictEqual(jump.getAttribute('aria-label'), jump.title, 'a screen reader is told the same');
        assert.strictEqual(jump.disabled, false, `the jump of ${label} is enabled ${state}`);
        const from = page.posted.length;
        jump.click();
        assert.deepStrictEqual(page.posted.slice(from), [{ type: 'openSettings', idea: IDEA, button: key }], 'it opens the settings and starts nothing');
      });
    }
  }
  const kept = page.saved[page.saved.length - 1] as { places: Record<string, unknown> };
  assert.strictEqual(kept.places.decisions, undefined, "a jump on a decision's card is no click on its Give input");

  page.activate(parts(page, 'settings-jump')[4]);
  page.send(answer());
  assert.deepStrictEqual(parts(page, 'settings-jump').map((each) => each.focused), [false, false, false, false, true], 'the focus returns to the jump of its own card');
});

test("the page draws the idea's run running, its clock ticking, and then how it ended", () => {
  let now = 1_000_000;
  const page = load({}, () => now);
  assert.ok(part(page, 'status-headline').has('idle'));
  assert.strictEqual(page.intervals(), 0);
  page.send(answer({ run: { recipe: 'review-mission-idea', variant: 'default', started: 988 } }));
  assert.strictEqual(text(part(page, 'status-headline')), 'Runningreview-mission-ideadefault12sShow terminalShow thinking');
  now += 60_000;
  page.tick();
  assert.strictEqual(text(part(page, 'status-clock')), '1m 12s');
  press(page, 'Show terminal');
  assert.deepStrictEqual(page.posted.slice(1), [{ type: 'showTerminal', idea: IDEA }]);
  page.send(answer({ lastRun: { outcome: 'stopped', line: 1, total: 1, skill: 'review-mission-idea' } }));
  assert.ok(part(page, 'status-headline').has('stopped'));
  assert.strictEqual(text(part(page, 'status-headline')), 'Stoppedline 1 of 1review-mission-idea');
  assert.strictEqual(page.intervals(), 0, 'the clock stops');
  page.send(answer({ lastRun: { outcome: 'finished' } }));
  assert.strictEqual(text(part(page, 'status-headline')), 'Finished');
});

test("the line on the queue stands beneath the status area's headline, whole in its hover text, and goes once nothing waits", () => {
  const LINE = 'Next in the queue: Promote to mission · 1 behind it · starts as soon as it can';
  const page = load();
  const bare = text(page.root);
  assert.deepStrictEqual(parts(page, 'status-queued'), []);
  page.send(answer({ queued: LINE }));
  assert.deepStrictEqual(part(page, 'status-area').children, [part(page, 'status-headline'), part(page, 'status-queued')]);
  assert.deepStrictEqual([text(part(page, 'status-queued')), part(page, 'status-queued').title], [LINE, LINE]);
  page.send(answer());
  assert.strictEqual(text(page.root), bare);
  assert.deepStrictEqual(parts(page, 'status-queued'), []);
});

test('the button of a conversation alone is disabled while a run of the idea goes, every other button and control staying usable, and enabled again once it ends', () => {
  const run = { recipe: 'discuss-in-mission-idea-context', variant: 'default', started: 988 };
  const starting = (page: Page) => parts(page, 'action').map((each) => [text(each.children[0]), each.disabled]);
  /** The buttons `names`, those of a conversation disabled where `going`; Give input is one on a decision. */
  const labelled = (names: string[], going: boolean) => names.map((name, at) => [name, going && (name === 'Ask in idea context' || (names === onDecisions && at >= 3))]);
  const conversation = (entry: object) => ({ ...entry, conversation: true });
  const talking = { ...BUTTONS, askIdea: conversation(BUTTONS.askIdea), inputIdeaDecision: conversation(BUTTONS.inputIdeaDecision) };
  const onQuestions = ['Review idea', 'Ask in idea context', 'Promote to mission', 'Give input', SAMPLE_LABEL, SAMPLE_LABEL];
  /** The buttons while a question with no sample is shown. */
  const onSecond = onQuestions.slice(0, 4);
  const onDecisions = ['Review idea', 'Ask in idea context', 'Promote to mission', 'Give input', 'Give input'];
  const page = load({ buttons: talking });
  assert.deepStrictEqual(starting(page), labelled(onQuestions, false));

  page.send(answer({ buttons: talking, run }));
  assert.deepStrictEqual(starting(page), labelled(onQuestions, true));
  assert.deepStrictEqual(selects(page.root).map((each) => each.disabled), onQuestions.map(() => false), 'the dropdowns stay usable');
  selects(page.root)[0].change('0');
  press(page, 'Show goal');
  part(page, 'goal');
  press(page, 'Hide goal');
  press(page, 'Open idea.md');
  press(page, 'Show terminal');
  parts(page, 'action')[2].click();
  assert.deepStrictEqual(page.posted.slice(1), [
    { type: 'selectVariant', idea: IDEA, button: 'reviewIdea', variant: 'default' },
    { type: 'openDocument', idea: IDEA },
    { type: 'showTerminal', idea: IDEA },
    { type: 'runButton', idea: IDEA, button: 'promoteIdea', variant: 'default' },
  ], 'a click posts as with no run going');
  press(page, 'Next');
  assert.strictEqual(shownQuestion(page), 'Two');
  press(page, 'Previous');
  page.key('ArrowRight');
  assert.strictEqual(shownQuestion(page), 'Two');
  assert.deepStrictEqual(starting(page), labelled(onSecond, true), 'another card is drawn so too');

  press(page, `${DECISIONS} (2)`);
  assert.deepStrictEqual(starting(page), labelled(onDecisions, true));
  assert.deepStrictEqual(selects(page.root).map((each) => each.disabled), onDecisions.map(() => false));

  for (const outcome of ['finished', 'stopped']) {
    page.send(answer({ buttons: talking, run }));
    page.send(answer({ buttons: talking, lastRun: { outcome } }));
    assert.deepStrictEqual(starting(page), labelled(onDecisions, false), `enabled again once the run ${outcome}`);
  }
  press(page, 'Open questions (3)');
  assert.deepStrictEqual(starting(page), labelled(onSecond, false));
  press(page, 'Previous');

  // A button that offers no variant is disabled whether a run goes or not, and one whose recipe cannot be run never, its click telling why.
  const buttons = { ...BUTTONS, reviewIdea: { state: 'disabled', cause: 'All are off.' }, askIdea: undefined };
  for (const going of [{ run }, {}]) {
    page.send(answer({ buttons, ...going }));
    assert.deepStrictEqual(starting(page), onQuestions.map((name) => [name, name === 'Review idea']));
  }
});

test("Show thinking stands beside Show terminal while a run of the idea goes, disabled with the posted cause until the extension posts a session to open, posts the idea when clicked, and leaves with the run", () => {
  const page = load();
  const run = { recipe: 'review-mission-idea', variant: 'default', started: 988 };
  const thinking = () => parts(page, 'show-thinking')[0];
  const controls = () => part(page, 'status-headline').all().filter((each) => each.tagName === 'button').map(text);
  assert.deepStrictEqual(controls(), [], 'an idle headline draws neither');

  for (const cause of ['No session yet.', "The session is open in the run's terminal."]) {
    page.send(answer({ run, runThinking: { state: 'none', cause } }));
    assert.deepStrictEqual(controls(), ['Show terminal', 'Show thinking']);
    assert.deepStrictEqual([thinking().disabled, thinking().title], [true, cause]);
  }
  page.send(answer({ run, runThinking: { state: 'ready' } }));
  assert.match(thinking().title, /session now running/);
  press(page, 'Show thinking');
  assert.deepStrictEqual(page.posted.slice(1), [{ type: 'showThinking', idea: IDEA }]);

  page.send(answer({ run }));
  assert.strictEqual(thinking().disabled, true, 'an answer posting no state draws it disabled');
  assert.notStrictEqual(thinking().title, '');

  for (const outcome of ['finished', 'stopped']) {
    page.send(answer({ run, runThinking: { state: 'ready' } }));
    assert.strictEqual(thinking().disabled, false);
    page.send(answer({ lastRun: { outcome } }));
    assert.deepStrictEqual(controls(), [], `a run ${outcome} leaves no control on the headline`);
  }

  // A promotion marks the idea as handed over before its run ends.
  page.send(answer({ handover: { mission: 'docs/mission_guide/', live: true }, run, runThinking: { state: 'ready' } }));
  assert.deepStrictEqual(controls(), ['Show terminal', 'Show thinking']);
});

test("a handed-over idea's page holds no control that starts a run", () => {
  const page = load({ handover: { mission: 'docs/mission_guide/', live: true }, lastRun: { outcome: 'finished' } });
  const none = () => assert.deepStrictEqual([...parts(page, 'action'), ...selects(page.root), ...parts(page, 'settings-jump')], []);
  none();
  press(page, `${DECISIONS} (2)`);
  assert.deepStrictEqual(decisions(page), ['Page order', 'File format'], 'the decisions left standing are still listed');
  none();
  assert.strictEqual(text(part(page, 'status-headline')), 'Finished', "the promotion's end is still told");
});
