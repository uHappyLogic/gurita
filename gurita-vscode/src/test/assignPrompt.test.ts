import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  ASSIGN_PLACEHOLDERS,
  ASSIGN_PROMPT_FILE,
  AssignPromptError,
  AssignValues,
  HandedHarness,
  enabledHarnesses,
  fencedGuideline,
  fillAssignPrompt,
  readAssignPrompt,
} from '../assignPrompt';
import { HarnessLists, HarnessStates, SHIPPED_LISTS } from '../harnessSettings';
import { composeLine } from '../lineValues';
import type { RemainingTask } from '../tasks';

// The prompt of the run that assigns a mission's remaining tasks, Auto-assign: the extension's own
// file, `gurita-vscode/assign_prompt.md`, which the build copies into `bundled/`, and its fill at run
// time with the guideline's text, the remaining tasks, and the person's enabled harnesses with their
// model and effort lists.

const EXTENSION_ROOT = path.join(__dirname, '..', '..');
const SOURCE = path.join(EXTENSION_ROOT, 'assign_prompt.md');
const ENTRY_MARK = 'Task assignment:';

const GUIDELINE = [
  '# Task assignment guideline',
  '',
  '## Parser work',
  '',
  '- Tasks: tasks that add or change a parser',
  '- Demands: deep reasoning over many cases at once; a mistake is costly',
  '- Harness: claude',
  '- Model: opus',
  '- Effort: xhigh',
  '',
  '## Documentation',
  '',
  '- Tasks: tasks that write or revise user documentation',
  '- Demands: routine prose; little held in view at once',
  '- Harness: codex',
  '- Model: gpt-6-luna',
  '- Effort: high',
  '',
  '',
].join('\n');

const TASKS: RemainingTask[] = [
  { title: 'Add The Parser', brief: 'Add the parser of the task list.\nVerified by its unit tests.' },
  { title: 'Write The Docs', brief: 'Describe the parser in `USAGE.md`.' },
];

const HARNESSES: HandedHarness[] = [
  { harness: 'claude', models: ['fable', 'opus', 'sonnet'], efforts: ['xhigh', 'high', 'medium'] },
  { harness: 'codex', models: ['gpt-6-luna'], efforts: ['high'] },
];

const VALUES: AssignValues = { guideline: GUIDELINE, tasks: TASKS, harnesses: HARNESSES };

/** The JSON array a filled prompt writes under the heading `heading`, read back. */
function writtenJson(prompt: string, heading: string): unknown {
  const part = prompt.split(`\n## ${heading}\n`)[1];
  assert.ok(part !== undefined, `the prompt holds the part ${heading}`);
  const match = /```json\n([\s\S]*?)\n```/.exec(part);
  assert.ok(match, `the ${heading} stand in a JSON block`);
  return JSON.parse(match[1]);
}

/** The guideline's text as a filled prompt writes it: the lines between its fence lines. */
function writtenGuideline(prompt: string): { fence: string; text: string } {
  const match = /\n(`{3,})markdown\n([\s\S]*?)\n\1\n/.exec(prompt);
  assert.ok(match, 'the guideline stands in one fenced block');
  return { fence: match[1], text: match[2] };
}

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(EXTENSION_ROOT, 'src', 'assignPrompt.ts'), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]vscode['"]|require\(\s*['"]vscode['"]\s*\)/);
});

test('the prompt is the extension\'s own file, which the build copies into bundled/ and keeps out of the package root', () => {
  assert.strictEqual(ASSIGN_PROMPT_FILE, 'bundled/assign_prompt.md');
  assert.ok(fs.existsSync(SOURCE), 'gurita-vscode/assign_prompt.md stands');
  const bundle = fs.readFileSync(path.join(EXTENSION_ROOT, 'scripts', 'bundle.js'), 'utf8');
  assert.match(bundle, /\[path\.join\(EXTENSION_ROOT, 'assign_prompt\.md'\), 'assign_prompt\.md'\]/, 'bundle.js copies it into bundled/ under its own name');
  const ignored = fs.readFileSync(path.join(EXTENSION_ROOT, '.vscodeignore'), 'utf8').split('\n');
  assert.ok(ignored.includes('assign_prompt.md'), 'the root copy is kept out of the VSIX');
  assert.strictEqual(readAssignPrompt(SOURCE), fs.readFileSync(SOURCE, 'utf8'));
});

test('the template holds each placeholder and no other', () => {
  const template = readAssignPrompt(SOURCE);
  for (const placeholder of ASSIGN_PLACEHOLDERS) {
    assert.ok(template.includes(placeholder), placeholder);
  }
  assert.deepStrictEqual([...new Set(template.match(/\{\{[A-Z_]+\}\}/g))].sort(), [...ASSIGN_PLACEHOLDERS].sort());
});

test('the prompt is filled with the guideline\'s text, the remaining tasks, and the enabled harnesses with their lists, leaving no placeholder', () => {
  const prompt = fillAssignPrompt(readAssignPrompt(SOURCE), VALUES);
  assert.doesNotMatch(prompt, /\{\{[A-Z_]+\}\}/);
  assert.deepStrictEqual(writtenGuideline(prompt), { fence: '```', text: GUIDELINE.replace(/\s+$/, '') }, 'the guideline whole, its trailing whitespace dropped');
  assert.deepStrictEqual(writtenJson(prompt, 'The remaining tasks'), [
    { title: 'Add The Parser', brief: 'Add the parser of the task list.\nVerified by its unit tests.' },
    { title: 'Write The Docs', brief: 'Describe the parser in `USAGE.md`.' },
  ], 'each task\'s title and brief, in the order handed');
  assert.deepStrictEqual(writtenJson(prompt, 'The harnesses you can name'), [
    { harness: 'claude', name: 'Claude Code', models: ['fable', 'opus', 'sonnet'], efforts: ['xhigh', 'high', 'medium'] },
    { harness: 'codex', name: 'Codex', models: ['gpt-6-luna'], efforts: ['high'] },
  ], 'each harness by its key, with its name and its lists, in the order handed');
  assert.ok(/^[A-Za-z]/.test(prompt), 'the prompt opens with a letter, so no CLI reads it as a flag, a command, or a skill');
  assert.ok(!/\s$/.test(prompt), 'its trailing whitespace is dropped');
  assert.doesNotMatch(prompt, /[/$]gurita:/, 'it invokes no skill of the plugin');
});

test('the fill writes each value\'s known fields alone and is handed no pick and no completed task', () => {
  const values = {
    guideline: GUIDELINE,
    tasks: [{ title: 'Add The Parser', brief: 'The brief.', pick: 'kept nowhere' }],
    harnesses: [{ harness: 'claude', models: ['opus'], efforts: ['xhigh'], enabled: true }],
    picks: { 'mission_a/': { 'Add The Parser': { title: 'Add The Parser', harness: 'codex' } } },
    completed: ['abc1234\t2026-11-26\tmission_a/\tEarlier Task'],
  } as unknown as AssignValues;
  const prompt = fillAssignPrompt(readAssignPrompt(SOURCE), values);
  assert.deepStrictEqual(Object.keys((writtenJson(prompt, 'The remaining tasks') as object[])[0]), ['title', 'brief']);
  assert.deepStrictEqual(Object.keys((writtenJson(prompt, 'The harnesses you can name') as object[])[0]), ['harness', 'name', 'models', 'efforts']);
  for (const absent of ['kept nowhere', 'mission_a/', 'abc1234', 'Earlier Task']) {
    assert.ok(!prompt.includes(absent), `${absent} is not written`);
  }
});

test('the prompt names no version of the guideline, and the fill computes none', () => {
  const template = readAssignPrompt(SOURCE);
  assert.doesNotMatch(template, /version/i, 'the template names no version');
  const prompt = fillAssignPrompt(template, VALUES);
  const text = GUIDELINE.replace(/\s+$/, '');
  for (const algorithm of ['sha1', 'sha256']) {
    for (const hashed of [GUIDELINE, text]) {
      const digest = crypto.createHash(algorithm).update(hashed).digest('hex');
      assert.ok(!prompt.includes(digest.slice(0, 7)), `no ${algorithm} of the guideline is written`);
    }
  }
  assert.strictEqual(prompt, fillAssignPrompt(template, VALUES), 'the same values fill the same prompt');
});

test('the prompt has the run read nothing beyond what it is handed: no file, no pick, no completed task', () => {
  const prompt = fillAssignPrompt(readAssignPrompt(SOURCE), VALUES);
  assert.ok(prompt.includes('Read no file and run no command: read no saved pick, no completed task, no commit, and no git history'));
  assert.ok(prompt.includes('do not open the guideline\'s file, whose whole text is given here'));
  assert.ok(prompt.includes('Write nothing into the project'));
});

test('the prompt has the run take the preferred values when the person has all three, and otherwise the nearest to the demand', () => {
  const prompt = fillAssignPrompt(readAssignPrompt(SOURCE), VALUES);
  assert.ok(prompt.includes('For each task, name the harness, the model, and the effort its session is to run under'));
  assert.ok(prompt.includes('Where the person has all three of that kind\'s preferred values, its preferred harness being one of the harnesses above, its preferred model in that harness\'s `models`, and its preferred effort in that harness\'s `efforts`, name exactly those three.'));
  assert.ok(prompt.includes('Otherwise, one of the three missing, name the values that person has nearest to what the kind demands, judged against its `Demands:`'));
  assert.ok(prompt.includes('These are the only values an entry can name: a harness by its key, and a model and an effort from that harness\'s own lists'));
});

test('the prompt has the run print one entry per task in the form the runner\'s assign command reads, with one example', () => {
  const template = readAssignPrompt(SOURCE);
  const prompt = fillAssignPrompt(template, VALUES);
  assert.ok(prompt.includes('Print one entry for every remaining task, and one only: a line of its own that opens with `Task assignment:`, followed on that same line by one JSON object holding exactly four fields, `title`, `harness`, `model`, and `effort`, each a string'));
  const examples = template.split('\n').filter((line) => line.trim().startsWith(ENTRY_MARK));
  assert.strictEqual(examples.length, 1, 'the template holds one example entry and no other line opening with the mark');
  const example = JSON.parse(examples[0].trim().slice(ENTRY_MARK.length)) as Record<string, unknown>;
  assert.deepStrictEqual(Object.keys(example), ['title', 'harness', 'model', 'effort']);
  assert.ok(Object.values(example).every((value) => typeof value === 'string' && value.trim() !== ''), 'each field a string that is not blank');
  const shipped = SHIPPED_LISTS[example.harness as 'claude'];
  assert.ok(shipped !== undefined, 'the example names a CLI harness by its key');
  assert.ok(shipped.models.includes(example.model as string) && shipped.efforts.includes(example.effort as string), 'its model and effort are in that harness\'s shipped lists');
  assert.ok(examples[0].startsWith('    '), 'the example stands as an indented block, apart from the prose');
});

test('a guideline holding fences, headings, quotes, or a placeholder\'s text is written whole and never filled in turn', () => {
  const guideline = '# Guideline\n\n```\ncode\n```\n\n## The remaining tasks\n\n````` five `` two "quoted" {{HARNESSES}} {{REMAINING_TASKS}}\n';
  const title = '{{GUIDELINE}} "quoted" ``` ## Assigning each task';
  const brief = 'Line one.\n```\n## What to print\n{{HARNESSES}}';
  const prompt = fillAssignPrompt(readAssignPrompt(SOURCE), { guideline, tasks: [{ title, brief }], harnesses: HARNESSES });
  const written = writtenGuideline(prompt);
  assert.strictEqual(written.fence, '``````', 'the fence is longer than any run of backticks the guideline holds');
  assert.strictEqual(written.text, guideline.replace(/\s+$/, ''));
  assert.deepStrictEqual(writtenJson(prompt.slice(prompt.indexOf(written.text) + written.text.length), 'The remaining tasks'), [{ title, brief }]);
  assert.strictEqual(prompt.split('{{HARNESSES}}').length, 3, 'the placeholder text in the guideline and the brief is written as it is');
  assert.strictEqual(prompt.split('\n## What to print\n').length, 2, 'a brief\'s heading stays inside its JSON string');
  assert.strictEqual(fencedGuideline('plain'), '```markdown\nplain\n```');
});

test('the filled prompt reaches each harness\'s CLI as one word of the composed headless line', () => {
  const prompt = fillAssignPrompt(readAssignPrompt(SOURCE), {
    ...VALUES,
    guideline: `${GUIDELINE}\nIt's "$HOME" and \`id\` and \\ and !.\n`,
  });
  for (const harness of ['claude', 'agy', 'codex'] as const) {
    const line = composeLine({ harness, model: 'opus', effort: 'high' }, 'headless', prompt);
    const word = execFileSync('/bin/sh', ['-c', `set -- ${line}; printf '%s' "$3"`], { encoding: 'utf8', maxBuffer: 1 << 24 });
    assert.strictEqual(word, prompt, harness);
  }
});

test('the enabled harnesses are the CLI harnesses switched on that list a model and an effort, in the Settings window\'s order', () => {
  const states: HarnessStates = { claude: true, antigravity: false, codex: true, 'claude-desktop': true };
  const lists: HarnessLists = {
    codex: { models: ['gpt-6-luna'], efforts: ['high'] },
    claude: { models: ['opus', 'sonnet'], efforts: ['xhigh', 'high'] },
    antigravity: { models: ['claude-opus-5-5'], efforts: ['high'] },
  };
  const handed = enabledHarnesses(states, lists);
  assert.deepStrictEqual(handed, [
    { harness: 'claude', models: ['opus', 'sonnet'], efforts: ['xhigh', 'high'] },
    { harness: 'codex', models: ['gpt-6-luna'], efforts: ['high'] },
  ], 'a disabled harness and Claude Desktop are left out');
  (handed[0].models as string[]).push('fable');
  assert.deepStrictEqual(lists.claude.models, ['opus', 'sonnet'], 'the lists are copied');
  assert.deepStrictEqual(enabledHarnesses({ ...states, antigravity: true }, { ...lists, codex: { models: [], efforts: ['high'] }, antigravity: { models: ['claude-opus-5-5'], efforts: [] } }).map((each) => each.harness), ['claude'], 'a harness listing no model or no effort is left out');
  assert.deepStrictEqual(enabledHarnesses({ claude: false, antigravity: false, codex: false, 'claude-desktop': true }, lists), []);
});

test('a template lacking a placeholder or holding another, and values the prompt cannot be filled with, are refused', () => {
  const template = readAssignPrompt(SOURCE);
  for (const placeholder of ASSIGN_PLACEHOLDERS) {
    assert.throws(() => fillAssignPrompt(template.split(placeholder).join(''), VALUES), AssignPromptError, placeholder);
  }
  assert.throws(() => fillAssignPrompt(`${template}\n{{GUIDELINE_VERSION}}\n`, VALUES), AssignPromptError);
  assert.throws(() => fillAssignPrompt(`${template}\n{{SAVED_PICKS}}\n`, VALUES), AssignPromptError);
  const refused: [string, Partial<AssignValues>][] = [
    ['a blank guideline', { guideline: ' \n\t\n' }],
    ['no remaining task', { tasks: [] }],
    ['a blank title', { tasks: [{ title: '  ', brief: 'b' }] }],
    ['a title handed twice', { tasks: [{ title: 'Add The Parser', brief: 'a' }, { title: ' Add The Parser ', brief: 'b' }] }],
    ['no harness', { harnesses: [] }],
    ['Claude Desktop', { harnesses: [{ harness: 'claude-desktop' as never, models: ['opus'], efforts: ['high'] }] }],
    ['a harness outside the three', { harnesses: [{ harness: 'agy' as never, models: ['opus'], efforts: ['high'] }] }],
    ['a harness handed twice', { harnesses: [HARNESSES[0], HARNESSES[0]] }],
    ['a harness listing no model', { harnesses: [{ harness: 'claude', models: [], efforts: ['high'] }] }],
    ['a harness listing no effort', { harnesses: [{ harness: 'claude', models: ['opus'], efforts: [] }] }],
    ['a blank model', { harnesses: [{ harness: 'claude', models: ['opus', ' '], efforts: ['high'] }] }],
    ['a blank effort', { harnesses: [{ harness: 'claude', models: ['opus'], efforts: [''] }] }],
  ];
  for (const [what, change] of refused) {
    assert.throws(() => fillAssignPrompt(template, { ...VALUES, ...change }), AssignPromptError, what);
  }
});
