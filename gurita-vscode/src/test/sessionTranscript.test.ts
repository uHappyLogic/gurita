import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  JsonLinesReader,
  SHORTENED_CHARACTERS,
  SHORTENED_LINES,
  SessionEntry,
  claudeEntries,
  claudeProjectName,
  claudeTranscriptFile,
  linesEntries,
  shorten,
} from '../sessionTranscript';
// The read of a task's session for its See thinking window: where a Claude Code session's transcript
// stands, and the entries a transcript in Claude Code's real form gives, read whole and as it grows.

/** A sample transcript in Claude Code's real form: a headless `complete-task` session, its bookkeeping records among its messages. */
const SAMPLE = path.join(__dirname, '..', '..', 'src', 'test', 'fixtures', 'sessions', '3f6c2a1e-8b4d-4c2f-9a7e-5d1b0c9e8f21.jsonl');

/** The task list's forty lines the sample's first tool result holds, shortened to its first twelve. */
const LISTING = Array.from({ length: 40 }, (_, index) => `${index + 1}\tline ${index + 1} of the task list`).join('\n');
const SKILL = `Base directory for this skill: /home/user/.claude/plugins/gurita/skills/complete-task\n\n# complete-task\n\n${Array.from(
  { length: 20 },
  (_, index) => `Step ${index + 1} of the skill's text, as the harness adds it on its own.`,
).join('\n')}`;

/** The entries the sample gives, in its order. */
const SAMPLE_ENTRIES: SessionEntry[] = [
  { kind: 'prompt', text: '/gurita:complete-task --mission pkg/mission_alpha/ Parse The Input' },
  { kind: 'context', ...shorten(SKILL) },
  { kind: 'thinking', text: "I'll read the task list first, then the mission's `requirements.md`.\n\n- the task is `Parse The Input`\n- its bar comes from the brief" },
  { kind: 'thinking', text: '' },
  { kind: 'message', text: 'Reading the task list.\n\nThe mission is `pkg/mission_alpha/`.' },
  { kind: 'toolCall', name: 'Bash', text: 'command: cat pkg/mission_alpha/TASKS_TODO.md\ndescription: Read the task list', omitted: 0 },
  { kind: 'toolResult', ...shorten(LISTING), error: false },
  { kind: 'toolCall', name: 'Read', text: 'file_path: /home/user/project/pkg/missing.md\nlimit: 20', omitted: 0 },
  { kind: 'toolResult', text: 'File does not exist.', omitted: 0, error: true },
  { kind: 'toolCall', name: 'ToolSearch', text: 'query: select:TaskStop\nmax_results: 5', omitted: 0 },
  { kind: 'toolResult', text: '[tool TaskStop]', omitted: 0, error: false },
  { kind: 'toolCall', name: 'Bash', text: 'command: git status --short\ndescription: Show working tree status', omitted: 0 },
  { kind: 'toolResult', text: ' M pkg/parser.py', omitted: 0, error: false },
  { kind: 'message', text: 'Task completed.' },
];

test("a transcript in Claude Code's real form gives the whole session in order: its prompt, the harness's context, the thinking, the messages, and the tool calls with their results, every bookkeeping record passed over", () => {
  const text = fs.readFileSync(SAMPLE, 'utf8');
  assert.ok(text.split('\n').some((line) => line.includes('"type":"file-history-snapshot"')), 'the sample holds bookkeeping records');
  assert.deepStrictEqual(linesEntries(text), SAMPLE_ENTRIES);
});

test('a tool call, a result, and context are shortened to their first lines and characters, the characters left out counted, and the shortened texts in the sample are so', () => {
  assert.deepStrictEqual(shorten('one\ntwo\nthree', 2, 100), { text: 'one\ntwo', omitted: 6 });
  assert.deepStrictEqual(shorten('abcdef', 5, 4), { text: 'abcd', omitted: 2 });
  assert.deepStrictEqual(shorten('kept whole\n', 5, 100), { text: 'kept whole', omitted: 0 });
  const listing = SAMPLE_ENTRIES[6] as { text: string; omitted: number };
  assert.strictEqual(listing.text.split('\n').length, SHORTENED_LINES);
  assert.ok(listing.omitted > 0 && listing.text.length + listing.omitted === LISTING.length);
  const skill = SAMPLE_ENTRIES[1] as { text: string; omitted: number };
  assert.ok(skill.text.length <= SHORTENED_CHARACTERS && skill.omitted > 0);
});

test('a record of Claude Code gives its entries alone: an assistant string message, a redacted thinking block, a server tool call, a prompt of text blocks, and nothing for any other record', () => {
  assert.deepStrictEqual(claudeEntries({ type: 'assistant', message: { content: 'Plain text.' } }), [{ kind: 'message', text: 'Plain text.' }]);
  assert.deepStrictEqual(claudeEntries({ type: 'assistant', message: { content: [{ type: 'redacted_thinking', data: 'x' }] } }), [{ kind: 'thinking', text: '' }]);
  assert.deepStrictEqual(claudeEntries({ type: 'assistant', message: { content: [{ type: 'server_tool_use', name: 'web_search', input: { query: 'q' } }] } }), [
    { kind: 'toolCall', name: 'web_search', text: 'query: q', omitted: 0 },
  ]);
  assert.deepStrictEqual(claudeEntries({ type: 'user', message: { content: [{ type: 'text', text: 'Carry on.' }] } }), [{ kind: 'prompt', text: 'Carry on.' }]);
  assert.deepStrictEqual(claudeEntries({ type: 'user', message: { content: [{ type: 'tool_result', content: [{ type: 'image', source: {} }] }] } }), [
    { kind: 'toolResult', text: '[image]', omitted: 0, error: false },
  ]);
  for (const record of [null, 'text', { type: 'system', message: { content: 'x' } }, { type: 'summary', summary: 'x' }, { type: 'assistant' }, { type: 'user', message: { content: '  ' } }]) {
    assert.deepStrictEqual(claudeEntries(record), []);
  }
});

test("a Claude Code session's transcript is found under its project's name, else in any project directory, and none is found when it stands nowhere or its id is no plain file name", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-transcript-home-'));
  const root = '/Users/someone/work/my_project.v2';
  assert.strictEqual(claudeProjectName(root), '-Users-someone-work-my-project-v2');
  const projects = path.join(home, '.claude', 'projects');
  const own = path.join(projects, claudeProjectName(root));
  fs.mkdirSync(own, { recursive: true });
  fs.writeFileSync(path.join(own, 'session-a.jsonl'), '');
  fs.mkdirSync(path.join(projects, '-elsewhere'), { recursive: true });
  fs.writeFileSync(path.join(projects, '-elsewhere', 'session-b.jsonl'), '');
  fs.mkdirSync(path.join(own, 'session-c.jsonl'));
  assert.strictEqual(claudeTranscriptFile(root, 'session-a', home), path.join(own, 'session-a.jsonl'));
  assert.strictEqual(claudeTranscriptFile(root, 'session-b', home), path.join(projects, '-elsewhere', 'session-b.jsonl'));
  assert.strictEqual(claudeTranscriptFile(root, 'session-c', home), undefined, 'a directory is no transcript');
  assert.strictEqual(claudeTranscriptFile(root, 'session-none', home), undefined);
  for (const id of ['', '../session-a', '.hidden', 'a/b']) {
    assert.strictEqual(claudeTranscriptFile(root, id, home), undefined, `${JSON.stringify(id)} finds none`);
  }
  assert.strictEqual(claudeTranscriptFile(root, 'session-a', path.join(home, 'no-home')), undefined);
});

test('a transcript is read as it grows, each read taking only what was written since, a last line not yet ended read without being kept, a file that shrank read afresh, and a file not standing giving its cause', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-transcript-'));
  const file = path.join(directory, 'session.jsonl');
  const record = (text: string): string => JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text }] } });
  const reader = new JsonLinesReader(file);
  const missing = reader.read();
  assert.strictEqual(missing.state, 'failed');

  fs.writeFileSync(file, `${record('one')}\n{"type":"mode"}\nnot json\n`);
  assert.deepStrictEqual(reader.read(), { state: 'read', entries: [{ kind: 'message', text: 'one' }] });
  const half = record('two');
  fs.appendFileSync(file, half.slice(0, 20));
  assert.deepStrictEqual(reader.read(), { state: 'read', entries: [{ kind: 'message', text: 'one' }] }, 'a half-written line gives nothing');
  fs.appendFileSync(file, half.slice(20));
  assert.deepStrictEqual(reader.read(), { state: 'read', entries: [{ kind: 'message', text: 'one' }, { kind: 'message', text: 'two' }] }, 'a whole last line not yet ended is read');
  fs.appendFileSync(file, `\n${record('three — ünïcode')}\n`);
  assert.deepStrictEqual(reader.read(), {
    state: 'read',
    entries: [
      { kind: 'message', text: 'one' },
      { kind: 'message', text: 'two' },
      { kind: 'message', text: 'three — ünïcode' },
    ],
  });
  fs.writeFileSync(file, `${record('afresh')}\n`);
  assert.deepStrictEqual(reader.read(), { state: 'read', entries: [{ kind: 'message', text: 'afresh' }] }, 'a shorter file is read from its start');
});
