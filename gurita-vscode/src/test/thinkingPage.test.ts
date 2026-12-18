import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { FakeElement, FakeText, Page, loadScript, stylesheetRules } from './fakePage';
import { antigravityEntries, antigravityJoin, codexEntries, linesEntries } from '../sessionTranscript';

// A Show thinking window's page script, compiled as the window loads it after the text renderer, run
// against the small stand-in for the DOM in `fakePage.ts`, drawing the session read from a sample
// transcript in Claude Code's real form, from a sample rollout file in Codex's real form, and from a
// sample kept print in Antigravity's real `stream-json` form, so the drawn page can be walked.

/** The sample transcript in Claude Code's real form. */
const SAMPLE = path.join(__dirname, '..', '..', 'src', 'test', 'fixtures', 'sessions', '3f6c2a1e-8b4d-4c2f-9a7e-5d1b0c9e8f21.jsonl');

const SESSION = {
  mission: 'pkg/mission_alpha/',
  title: 'Parse The Input',
  harness: 'claude',
  sessionId: '3f6c2a1e-8b4d-4c2f-9a7e-5d1b0c9e8f21',
  file: '/home/user/.claude/projects/-home-user-project/3f6c2a1e-8b4d-4c2f-9a7e-5d1b0c9e8f21.jsonl',
};

/** The answer the extension posts for the sample session. */
function answer(read: unknown = { state: 'read', entries: linesEntries(fs.readFileSync(SAMPLE, 'utf8')) }): unknown {
  return { type: 'thinking', session: SESSION, read };
}

/** The elements of `page` carrying the class `name`. */
function parts(page: Page, name: string): FakeElement[] {
  return page.root.all().filter((each) => each.has(name));
}

/** The text an element shows, its text nodes and its children's text joined. */
function text(node: FakeElement | FakeText): string {
  return node instanceof FakeText ? node.textContent : node.children.length > 0 ? node.children.map(text).join('') : node.textContent;
}

test('the page posts ready on loading and draws one reading line until the first answer, ignoring any other message', () => {
  const page = loadScript('thinking.js');
  assert.deepStrictEqual(page.posted, [{ type: 'ready' }]);
  assert.deepStrictEqual(page.root.children.map(text), ['Reading the session…']);
  page.send({ type: 'other' });
  page.send({ type: 'thinking', session: null, read: null });
  assert.deepStrictEqual(page.root.children.map(text), ['Reading the session…']);
});

test("the page draws the task's title, the session's harness, id, and transcript, then the whole session in order, each entry under its label, the prompt, thinking, and messages through the text renderer, and context, tool calls, and results as shortened preformatted text", () => {
  const page = loadScript('thinking.js');
  page.send(answer());
  const head = parts(page, 'thinking-head')[0];
  assert.strictEqual(text(head.children[0]), 'Parse The Input');
  assert.strictEqual(text(parts(page, 'thinking-facts')[0]), `Claude Code · session ${SESSION.sessionId} · ${SESSION.file}`);

  const entries = parts(page, 'entry');
  assert.deepStrictEqual(
    entries.map((entry) => text(entry.children[0])),
    ['Prompt', 'Context', 'Thinking', 'Thinking', 'Message', 'Tool call Bash', 'Result', 'Tool call Read', 'Error', 'Tool call ToolSearch', 'Result', 'Tool call Bash', 'Result', 'Message'],
    'every entry in the order the session made it, a result the tool marked as an error labelled so',
  );
  assert.strictEqual(text(entries[0].children[1]), '/gurita:complete-task --mission pkg/mission_alpha/ Parse The Input');

  // The thinking through the text renderer: a paragraph with code, and a list.
  const thinking = entries[2].children[1] as FakeElement;
  assert.deepStrictEqual((thinking.children as FakeElement[]).map((block) => block.tagName), ['p', 'ul']);
  assert.ok(thinking.all().some((each) => each.tagName === 'code' && each.textContent === 'requirements.md'), 'a stretch between backticks shows as code');
  assert.strictEqual(text(entries[3].children[1]), 'Its text is not kept in the transcript.', 'a thinking block the transcript keeps no text of says so');
  assert.ok(entries[4].all().some((each) => each.tagName === 'code' && each.textContent === 'pkg/mission_alpha/'));

  // A tool call by its tool's name, with its input; its result shortened, the characters left out told beneath it.
  assert.ok(entries[5].all().some((each) => each.tagName === 'code' && each.textContent === 'Bash'));
  assert.strictEqual(text(entries[5].children[1]), 'command: cat pkg/mission_alpha/TASKS_TODO.md\ndescription: Read the task list');
  const result = entries[6];
  assert.strictEqual(result.children[1].constructor, FakeElement);
  assert.strictEqual((result.children[1] as FakeElement).tagName, 'pre');
  assert.strictEqual(text(result.children[1]).split('\n').length, 12);
  assert.match(text(result.children[2]), /^… [0-9,]+ more characters not shown$/);
  assert.match(text(entries[1].children[2]), /more characters not shown/, 'the context the harness added is shortened too');
  assert.ok(entries[8].has('entry-error'));
  assert.strictEqual(entries[7].children.length, 2, 'a text kept whole tells nothing left out');
});

test("a step's page is headed by its run's recipe, its place among the run's lines, and its skill, a line invoking no skill by the first two, above the facts and the session drawn as a task's are", () => {
  const page = loadScript('thinking.js');
  page.send(answer());
  const task = { facts: text(parts(page, 'thinking-facts')[0]), entries: parts(page, 'entry').map(text) };
  const { mission, ...session } = SESSION;
  const step = { recipe: 'Derive tasks', line: 2, total: 2, skill: 'derive-tasks' };
  const read = { state: 'read', entries: linesEntries(fs.readFileSync(SAMPLE, 'utf8')) };
  const heading = (): string[] => page.root.all().filter((each) => each.tagName === 'h2').map(text);
  const send = (over: Record<string, unknown>): void => page.send({ type: 'thinking', session: { ...session, ...over }, read });
  send({ mission, title: 'derive-tasks', step });
  assert.deepStrictEqual(heading(), ['Derive tasks · line 2 of 2 · derive-tasks']);
  assert.deepStrictEqual({ facts: text(parts(page, 'thinking-facts')[0]), entries: parts(page, 'entry').map(text) }, task);
  send({ mission, title: 'Auto-assign', step: { recipe: 'Auto-assign', line: 1, total: 1 } });
  assert.deepStrictEqual(heading(), ['Auto-assign · line 1 of 1']);
  send({ idea: 'ideas/alpha/', title: 'review-mission-idea', step: { recipe: 'review-mission-idea', line: 1, total: 1, skill: 'review-mission-idea' } });
  assert.deepStrictEqual(heading(), ['review-mission-idea · line 1 of 1 · review-mission-idea']);
});

test("a Codex session's page draws the harness's name and the rollout file, then its session in the window's one common form: the context, the prompt, the reasoning summaries as thinking, the messages, and each tool call with its output", () => {
  const thread = '01a21cf5-84a8-7a40-b6fe-c840488f7b36';
  const rollout = path.join(__dirname, '..', '..', 'src', 'test', 'fixtures', 'sessions', 'codex', `rollout-2026-11-27T13-23-02-${thread}.jsonl`);
  const session = { ...SESSION, harness: 'codex', sessionId: thread, file: `/home/user/.codex/sessions/2026/11/27/rollout-2026-11-27T13-23-02-${thread}.jsonl` };
  const page = loadScript('thinking.js');
  page.send({ type: 'thinking', session, read: { state: 'read', entries: linesEntries(fs.readFileSync(rollout, 'utf8'), codexEntries) } });
  assert.strictEqual(text(parts(page, 'thinking-facts')[0]), `Codex · session ${thread} · ${session.file}`);
  const entries = parts(page, 'entry');
  const labels = entries.map((entry) => text(entry.children[0]));
  assert.deepStrictEqual(labels.slice(0, 10), ['Context', 'Context', 'Context', 'Context', 'Context', 'Prompt', 'Context', 'Thinking', 'Message', 'Tool call exec']);
  assert.strictEqual(labels[labels.length - 1], 'Message');
  assert.strictEqual(text(entries[5].children[1]), '$gurita:complete-task --mission pkg/mission_alpha/ Parse The Input');
  // A reasoning summary through the text renderer, its bold markers kept as written.
  assert.strictEqual(text(entries[7].children[1]), '**Finding skill paths**');
  assert.ok(entries[7].has('entry-thinking'));
  assert.ok(!labels.includes('Error'), 'no output of the sample is marked unsuccessful');
  assert.ok(!entries.some((entry) => text(entry) === 'ThinkingIts text is not kept in the transcript.'), 'a reasoning item stored encrypted is not drawn at all');
  assert.strictEqual(text(entries[entries.length - 1].children[1]), 'Task completed.');
});

test("an Antigravity session's page draws the harness's name and the kept print, the line saying an interactive resume of the task does not appear, then its session in the window's one common form", () => {
  const conversation = '59ffce63-7bf6-4432-8e83-d7c9797d1430';
  const sample = path.join(__dirname, '..', '..', 'src', 'test', 'fixtures', 'sessions', 'antigravity', `${conversation}.jsonl`);
  const session = { ...SESSION, harness: 'antigravity', sessionId: conversation, file: `/home/user/.gurita/antigravity-prints/${conversation}.jsonl` };
  const page = loadScript('thinking.js');
  page.send({ type: 'thinking', session, read: { state: 'read', entries: linesEntries(fs.readFileSync(sample, 'utf8'), antigravityEntries, antigravityJoin) } });
  assert.strictEqual(text(parts(page, 'thinking-facts')[0]), `Antigravity · session ${conversation} · ${session.file}`);
  assert.deepStrictEqual(parts(page, 'thinking-note').map(text), [
    'This is the headless print the task run kept. An interactive resume of the task is not teed, so it does not appear here.',
  ]);
  const entries = parts(page, 'entry');
  assert.deepStrictEqual(
    entries.map((entry) => text(entry.children[0])),
    ['Context', 'Tool call run_command', 'Result', 'Tool call run_command', 'Result', 'Message', 'Context', 'Tool call run_command', 'Result', 'Message'],
  );
  // The joined message through the text renderer: its bold, its list, and its code.
  const message = entries[5].children[1] as FakeElement;
  assert.ok(message.all().some((each) => each.tagName === 'ul'), 'its list shows as one');
  assert.ok(message.all().some((each) => each.tagName === 'code' && each.textContent === 'cat note.txt'));
  assert.strictEqual(text(entries[entries.length - 1].children[1]), 'Task completed.');
  // A Claude Code or Codex session's page draws no such line.
  page.send(answer());
  assert.deepStrictEqual(parts(page, 'thinking-note'), []);
});

test("each answer redraws the whole session, a session holding nothing yet draws the line saying so, and a transcript that could not be read its failure line with the cause", () => {
  const page = loadScript('thinking.js');
  page.send(answer({ state: 'read', entries: [{ kind: 'message', text: 'First.' }] }));
  assert.strictEqual(parts(page, 'entry').length, 1);
  page.send(answer());
  assert.strictEqual(parts(page, 'entry').length, 14, 'a later answer redraws the whole session');
  page.send(answer({ state: 'read', entries: [] }));
  assert.deepStrictEqual(parts(page, 'thinking-empty').map(text), ['The session holds nothing yet.']);
  page.send(answer({ state: 'failed', cause: 'ENOENT: no such file' }));
  const notice = parts(page, 'notice')[0];
  assert.deepStrictEqual(notice.children.map(text), ["The session's transcript could not be read.", 'ENOENT: no such file']);
  assert.strictEqual(parts(page, 'entry').length, 0);
});

test('every value is drawn as text, never as markup', () => {
  const page = loadScript('thinking.js');
  page.send(answer({ state: 'read', entries: [{ kind: 'toolResult', text: '<img src=x onerror=alert(1)>', omitted: 0, error: false }, { kind: 'message', text: '<b>bold</b>' }] }));
  const entries = parts(page, 'entry');
  assert.strictEqual(text(entries[0].children[1]), '<img src=x onerror=alert(1)>');
  assert.strictEqual(text(entries[1].children[1]), '<b>bold</b>');
  assert.ok(!page.root.all().some((each) => each.tagName === 'img' || each.tagName === 'b'));
});

test("the stylesheet sets a Show thinking window's entries, its thinking muted and its preformatted text wrapping, and its code as the other windows' code", () => {
  const rules = stylesheetRules();
  const rule = (selector: string) => rules.find((each) => each.selectors.includes(selector))?.declarations;
  assert.strictEqual(rule('.entries pre.entry-text')?.get('white-space'), 'pre-wrap');
  assert.ok(rule('.entries .entry-thinking .entry-body')?.has('opacity'));
  assert.ok(rule('.thinking code')?.has('background'));
});
