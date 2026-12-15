import { test } from 'node:test';
import * as assert from 'node:assert';
import { FakeElement, FakeText, Page, loadScript } from './fakePage';

// An idea's window's page script, compiled as the window loads it after the text renderer, run
// against the small stand-in for the DOM in `fakePage.ts`, so the drawn page can be walked and its
// posts read.

const IDEA = 'ideas/guide/';
const DECISIONS = 'Decisions to be made during delivery';

const question = (title: string, samples: string[] = []) => ({ title, text: `The \`text\` of ${title}.`, samples });
const decision = (identifier: string) => ({ identifier, text: `What ${identifier} is.` });
const read = (content: unknown) => ({ state: 'read', content });
const failed = (message: string) => ({ state: 'failed', message });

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
      ...parts,
    },
  };
}

function load(parts?: Record<string, unknown>): Page {
  const page = loadScript('idea.js');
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

/** The identifiers of the decisions marked selected, by their radio button and by their look. */
function selected(page: Page): string[] {
  const entries = parts(page, 'decision');
  const checked = entries.filter((each) => each.all().some((node) => node.tagName === 'input' && node.checked));
  assert.deepStrictEqual(checked, entries.filter((each) => each.has('selected')));
  return checked.map((each) => text(each.all().find((node) => node.has('decision-identifier')) as FakeElement));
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
  assert.deepStrictEqual(parts(load(), 'goal'), [], 'a fresh load hides it');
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
  assert.deepStrictEqual(parts(page, 'sample').map(text), ['A newcomer', 'A <b>maintainer</b>'], 'markup is drawn as text');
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

test('the decisions stand in a sub tab of their own, exactly one of them selected', () => {
  const page = load();
  const tabs = parts(page, 'pane-tab');
  assert.deepStrictEqual(tabs.map(text), ['Open questions (3)', `${DECISIONS} (2)`]);
  assert.deepStrictEqual(tabs.map((each) => each.getAttribute('aria-selected')), ['true', 'false']);
  assert.deepStrictEqual(parts(page, 'decision'), []);
  press(page, `${DECISIONS} (2)`);
  assert.deepStrictEqual(parts(page, 'card'), [], "only the selected pane's content is drawn");
  assert.deepStrictEqual(parts(page, 'decision').map(text), ['Page orderWhat Page order is.', 'File formatWhat File format is.']);
  assert.deepStrictEqual(selected(page), ['Page order']);
  page.root.all().filter((each) => each.tagName === 'input')[1].change('1');
  assert.deepStrictEqual(selected(page), ['File format']);
  page.key('ArrowRight');
  assert.deepStrictEqual(selected(page), ['File format'], 'the arrow keys step the questions alone');

  page.send(answer({ decisions: read([decision('File format'), decision('Page order'), decision('Tone')]) }));
  assert.deepStrictEqual(selected(page), ['File format'], 'the selection follows its identifier through a redraw, the sub tab kept');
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
  assert.deepStrictEqual(selected(page), ['Page order']);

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

test('the failure and the notice of an idea no longer found replace the whole page, the next answer drawing it again with its goal hidden', () => {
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
  assert.deepStrictEqual(parts(page, 'goal'), []);
});
