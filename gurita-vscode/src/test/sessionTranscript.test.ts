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
  codexEntries,
  codexRolloutFile,
  linesEntries,
  sessionEntries,
  sessionTranscriptFile,
  shorten,
} from '../sessionTranscript';
// The read of a task's session for its See thinking window: where a Claude Code session's transcript
// and a Codex session's rollout file stand, and the entries a transcript in Claude Code's real form
// and a rollout file in Codex's real form give, read whole and as they grow.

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

/** The thread id of the sample rollout, taken from a real `codex exec` session of `complete-task` on `codex-cli` 0.172.0. */
const CODEX_THREAD = '01a21cf5-84a8-7a40-b6fe-c840488f7b36';

/** A sample rollout file in Codex's real form, its machine's paths and account ids replaced and its longest texts and encrypted reasoning cut short. */
const CODEX_SAMPLE = path.join(__dirname, '..', '..', 'src', 'test', 'fixtures', 'sessions', 'codex', `rollout-2026-11-27T13-23-02-${CODEX_THREAD}.jsonl`);

test("a rollout file in Codex's real form gives the whole session in order: the harness's context, the prompt, the skill's text, the reasoning its summaries hold in the clear, the messages, and the tool calls with their outputs, the encrypted reasoning and every other record passed over", () => {
  const text = fs.readFileSync(CODEX_SAMPLE, 'utf8');
  const records = text.split('\n').filter((line) => line !== '').map((line) => JSON.parse(line) as { type: string; payload: { type?: string; summary?: unknown[]; encrypted_content?: string } });
  assert.ok(records.some((record) => record.type === 'event_msg') && records.some((record) => record.type === 'session_meta'), 'the sample holds the records repeated or kept for bookkeeping');
  const encrypted = records.filter((record) => record.payload.type === 'reasoning' && record.payload.summary?.length === 0);
  assert.ok(encrypted.length >= 2 && encrypted.every((record) => typeof record.payload.encrypted_content === 'string'), 'the sample holds reasoning stored encrypted alone');
  const entries = linesEntries(text, codexEntries);
  assert.deepStrictEqual(
    entries.map((entry) => (entry.kind === 'toolCall' ? `toolCall ${entry.name}` : entry.kind)),
    [
      ...Array<string>(5).fill('context'),
      'prompt',
      'context',
      'thinking',
      'message',
      ...['toolCall exec', 'toolResult', 'thinking', 'toolCall exec', 'toolResult', 'toolCall exec', 'toolResult', 'thinking', 'toolCall exec', 'toolResult', 'thinking'],
      'message',
      ...['toolCall exec', 'toolResult', 'thinking', 'toolCall exec', 'toolResult', 'thinking', 'toolCall exec', 'toolResult', 'thinking', 'toolCall exec', 'toolResult'],
      'message',
    ],
  );
  assert.deepStrictEqual(entries[5], { kind: 'prompt', text: '$gurita:complete-task --mission pkg/mission_alpha/ Parse The Input' });
  const agents = entries[4] as { text: string; omitted: number };
  assert.match(agents.text, /^# AGENTS\.md instructions for \/home\/user\/project\n[\s\S]*<\/INSTRUCTIONS>$/);
  assert.ok(agents.omitted > '<environment_context>'.length, "the project's AGENTS.md and the environment are one context entry, shortened");
  assert.match((entries[6] as { text: string }).text, /^<skill>\n<name>gurita:complete-task<\/name>/, "the selected skill's text is context");
  assert.deepStrictEqual(
    entries.filter((entry) => entry.kind === 'thinking'),
    [
      '**Finding skill paths**',
      '**Awaiting root cwd**',
      '**Reading root AGENTS instructions**',
      '**Inspecting status and files**',
      '**Implementing parser.py**',
      '**Running parser command**',
      '**Checking changed paths**\n\n**Preparing task removal**',
    ].map((thinking) => ({ kind: 'thinking', text: thinking })),
    'each summary the file holds in the clear, a reasoning item holding none left out',
  );
  assert.deepStrictEqual(entries[12], {
    kind: 'toolCall',
    name: 'exec',
    text: 'const r = await tools.exec_command({cmd:"cat pkg/mission_alpha/TASKS_TODO.md",yield_time_ms:10000,max_output_tokens:3000});\ntext(r.output);',
    omitted: 0,
  });
  assert.deepStrictEqual(entries[28], {
    kind: 'toolResult',
    text: 'Script completed\nWall time 0.4 seconds\nOutput:\n{"exit_code":0,"output":"name: alpha\\nsize: 3\\n"}',
    omitted: 0,
    error: false,
  });
  assert.deepStrictEqual(entries[entries.length - 1], { kind: 'message', text: 'Task completed.' });
  const listing = entries[10] as { text: string; omitted: number };
  assert.ok(listing.omitted > 0 && listing.text.split('\n').length <= SHORTENED_LINES, 'a long output is shortened');
  const skill = entries[6] as { text: string; omitted: number };
  assert.ok(skill.omitted > 0 && skill.text.length <= SHORTENED_CHARACTERS, "the skill's text is shortened");
  for (const entry of entries) {
    assert.ok(!('text' in entry) || !entry.text.includes('gAAAAA'), 'no encrypted reasoning is drawn');
  }
});

test('a record of Codex gives its entries alone: a function call by its arguments, its output, an unsuccessful output as an error, reasoning text in the clear, a user message whose parts are not marked, a message from a sub-agent, and nothing for an encrypted reasoning item or any other record', () => {
  const item = (payload: Record<string, unknown>): unknown => ({ timestamp: '2026-11-27T12:00:00.000Z', type: 'response_item', payload });
  assert.deepStrictEqual(codexEntries(item({ type: 'function_call', name: 'spawn_agent', namespace: 'collaboration', arguments: '{"task_name":"alt","fork_turns":"none"}', call_id: 'c1' })), [
    { kind: 'toolCall', name: 'spawn_agent', text: 'task_name: alt\nfork_turns: none', omitted: 0 },
  ]);
  assert.deepStrictEqual(codexEntries(item({ type: 'function_call', name: 'shell', arguments: 'not json' })), [{ kind: 'toolCall', name: 'shell', text: 'not json', omitted: 0 }]);
  assert.deepStrictEqual(codexEntries(item({ type: 'function_call_output', call_id: 'c1', output: '{"task_name":"/root/alt"}' })), [
    { kind: 'toolResult', text: '{"task_name":"/root/alt"}', omitted: 0, error: false },
  ]);
  assert.deepStrictEqual(codexEntries(item({ type: 'function_call_output', call_id: 'c2', output: { content: 'exit 1', success: false } })), [
    { kind: 'toolResult', text: 'exit 1', omitted: 0, error: true },
  ]);
  assert.deepStrictEqual(codexEntries(item({ type: 'custom_tool_call_output', output: [{ type: 'input_text', text: 'Output:\n' }, { type: 'input_image', image_url: 'x' }] })), [
    { kind: 'toolResult', text: 'Output:\n[input_image]', omitted: 0, error: false },
  ]);
  assert.deepStrictEqual(
    codexEntries(item({ type: 'reasoning', summary: [{ type: 'summary_text', text: '**Planning**' }], content: [{ type: 'reasoning_text', text: 'First the list.' }], encrypted_content: 'gAAAA' })),
    [{ kind: 'thinking', text: '**Planning**\n\nFirst the list.' }],
  );
  assert.deepStrictEqual(codexEntries(item({ type: 'reasoning', summary: [], encrypted_content: 'gAAAA' })), [], 'a reasoning item stored encrypted alone is left out');
  assert.deepStrictEqual(
    codexEntries(item({ type: 'message', role: 'user', content: [{ type: 'input_text', text: '<environment_context>\n  <cwd>/p</cwd>\n</environment_context>' }, { type: 'input_text', text: 'Carry on.' }] })),
    [
      { kind: 'context', text: '<environment_context>\n  <cwd>/p</cwd>\n</environment_context>', omitted: 0 },
      { kind: 'prompt', text: 'Carry on.' },
    ],
  );
  assert.deepStrictEqual(codexEntries(item({ type: 'message', role: 'developer', content: [{ type: 'input_text', text: 'One.' }, { type: 'input_text', text: 'Two.' }] })), [
    { kind: 'context', text: 'One.\n\nTwo.', omitted: 0 },
  ]);
  assert.deepStrictEqual(codexEntries(item({ type: 'agent_message', author: '/root/alt', content: [{ type: 'input_text', text: 'Payload: done' }] })), [
    { kind: 'context', text: 'Payload: done', omitted: 0 },
  ]);
  for (const record of [
    null,
    'text',
    { type: 'event_msg', payload: { type: 'item_completed', item: { type: 'AgentMessage', content: [{ type: 'Text', text: 'x' }] } } },
    { type: 'session_meta', payload: { id: CODEX_THREAD } },
    item({ type: 'additional_tools', tools: [] }),
    item({ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: '  ' }] }),
    { type: 'response_item' },
  ]) {
    assert.deepStrictEqual(codexEntries(record), []);
  }
});

test("a Codex session's rollout file is found by its thread id in the day directory its id's time names, else in any day directory, and none is found when it stands nowhere or its id is no plain file name", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-rollout-home-'));
  const sessions = path.join(home, '.codex', 'sessions');
  // The day the sample's UUIDv7 thread id names, in local time, as Codex names its day directories.
  const made = new Date(parseInt(CODEX_THREAD.slice(0, 8) + CODEX_THREAD.slice(9, 13), 16));
  const two = (value: number): string => String(value).padStart(2, '0');
  const own = path.join(sessions, String(made.getFullYear()), two(made.getMonth() + 1), two(made.getDate()));
  fs.mkdirSync(own, { recursive: true });
  const file = path.join(own, `rollout-2026-11-27T13-23-02-${CODEX_THREAD}.jsonl`);
  fs.copyFileSync(CODEX_SAMPLE, file);
  assert.strictEqual(codexRolloutFile(CODEX_THREAD, home), file);
  // A thread whose id names no day, its rollout standing in another day directory, and names that are no rollout file.
  const other = path.join(sessions, '2025', '01', '02');
  fs.mkdirSync(other, { recursive: true });
  fs.writeFileSync(path.join(other, 'rollout-2025-01-02T10-00-00-thread-other.jsonl'), '');
  fs.writeFileSync(path.join(other, 'thread-plain.jsonl'), '');
  fs.mkdirSync(path.join(other, 'rollout-2025-01-02T10-00-00-thread-dir.jsonl'));
  assert.strictEqual(codexRolloutFile('thread-other', home), path.join(other, 'rollout-2025-01-02T10-00-00-thread-other.jsonl'));
  assert.strictEqual(codexRolloutFile('thread-plain', home), undefined, 'a file not named as a rollout is none');
  assert.strictEqual(codexRolloutFile('thread-dir', home), undefined, 'a directory is no rollout file');
  assert.strictEqual(codexRolloutFile('01a21cf5-0000-7000-8000-000000000000', home), undefined);
  for (const id of ['', '../x', '.hidden', 'a/b']) {
    assert.strictEqual(codexRolloutFile(id, home), undefined, `${JSON.stringify(id)} finds none`);
  }
  assert.strictEqual(codexRolloutFile(CODEX_THREAD, path.join(home, 'no-home')), undefined);

  // The transcript of a session by its harness: a Codex session's rollout file, a Claude Code session's transcript, and none for Antigravity.
  assert.strictEqual(sessionTranscriptFile('/p', 'codex', CODEX_THREAD, home), file);
  assert.strictEqual(sessionTranscriptFile('/p', 'antigravity', CODEX_THREAD, home), undefined);
  assert.strictEqual(sessionTranscriptFile('/p', 'claude', CODEX_THREAD, home), undefined, 'a Codex rollout is no Claude Code transcript');
  assert.strictEqual(sessionEntries('codex'), codexEntries);
  assert.strictEqual(sessionEntries('claude'), claudeEntries);
});

test('a rollout file is read as it grows through the incremental reader in its own form, a half-written last record giving nothing until it is whole', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-rollout-'));
  const file = path.join(directory, `rollout-2026-11-27T13-23-02-${CODEX_THREAD}.jsonl`);
  const lines = fs.readFileSync(CODEX_SAMPLE, 'utf8').split('\n').filter((line) => line !== '');
  const reader = new JsonLinesReader(file, codexEntries);
  fs.writeFileSync(file, `${lines.slice(0, 12).join('\n')}\n`);
  const first = reader.read() as { state: 'read'; entries: SessionEntry[] };
  assert.deepStrictEqual(first.entries.map((entry) => entry.kind), [...Array<string>(5).fill('context'), 'prompt']);
  fs.appendFileSync(file, lines[12].slice(0, 30));
  assert.strictEqual((reader.read() as { entries: SessionEntry[] }).entries.length, 6, 'a half-written record gives nothing');
  fs.appendFileSync(file, `${lines[12].slice(30)}\n${lines.slice(13).join('\n')}\n`);
  assert.deepStrictEqual(reader.read(), { state: 'read', entries: linesEntries(fs.readFileSync(CODEX_SAMPLE, 'utf8'), codexEntries) });
});
