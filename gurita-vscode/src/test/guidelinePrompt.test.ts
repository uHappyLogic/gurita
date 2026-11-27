import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { SavedPick, SavedPicks } from '../assignmentStores';
import {
  GUIDELINE_FILE,
  GUIDELINE_PARTS,
  GUIDELINE_PLACEHOLDERS,
  GUIDELINE_PROMPT_FILE,
  GuidelinePromptError,
  fillGuidelinePrompt,
  handedPicks,
  readGuidelinePrompt,
  shellWord,
} from '../guidelinePrompt';

// The prompt of the run that writes or updates the assignment guideline: the extension's own file,
// `gurita-vscode/guideline_prompt.md`, which the build copies into `bundled/`, and its fill at run
// time with the write the run makes, the bundled missions tool's path, and the saved picks it is
// handed.

const EXTENSION_ROOT = path.join(__dirname, '..', '..');
const SOURCE = path.join(EXTENSION_ROOT, 'guideline_prompt.md');
const TOOL = '/home/someone/.vscode/extensions/busyminds.gurita-vscode-0.5.0/bundled/missions.py';

function pick(title: string, pickedAt: string, more: Partial<SavedPick> = {}): SavedPick {
  return {
    title,
    brief: `The brief of ${title}.`,
    harness: 'claude',
    model: 'opus',
    effort: 'xhigh',
    replaced: { harness: 'codex', model: 'gpt-6-luna', effort: 'high', source: 'auto-assign' },
    pickedAt,
    ...more,
  };
}

const PICKS: SavedPicks = {
  'gurita-vscode/mission_b/': {
    'Later Task': pick('Later Task', '2026-11-27T10:00:00.000Z', { harness: 'antigravity', model: 'claude-opus-5-5', effort: 'high' }),
  },
  'mission_a/': {
    'Second Task': pick('Second Task', '2026-11-26T09:00:00.000Z', { replaced: { harness: 'claude', model: 'opus', effort: 'high', source: 'default' } }),
    'First Task': pick('First Task', '2026-11-26T09:00:00.000Z'),
  },
};

/** The JSON array the filled prompt writes the picks as, read back. */
function writtenPicks(prompt: string): unknown {
  const match = /```json\n([\s\S]*?)\n```/.exec(prompt);
  assert.ok(match, 'the picks stand in a JSON block');
  return JSON.parse(match[1]);
}

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(EXTENSION_ROOT, 'src', 'guidelinePrompt.ts'), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]vscode['"]|require\(\s*['"]vscode['"]\s*\)/);
});

test('the prompt is the extension\'s own file, which the build copies into bundled/ and keeps out of the package root', () => {
  assert.strictEqual(GUIDELINE_PROMPT_FILE, 'bundled/guideline_prompt.md');
  assert.strictEqual(GUIDELINE_FILE, 'task_assignment_guideline.md');
  assert.ok(fs.existsSync(SOURCE), 'gurita-vscode/guideline_prompt.md stands');
  const bundle = fs.readFileSync(path.join(EXTENSION_ROOT, 'scripts', 'bundle.js'), 'utf8');
  assert.match(bundle, /\[path\.join\(EXTENSION_ROOT, 'guideline_prompt\.md'\), 'guideline_prompt\.md'\]/, 'bundle.js copies it into bundled/ under its own name');
  const ignored = fs.readFileSync(path.join(EXTENSION_ROOT, '.vscodeignore'), 'utf8').split('\n');
  assert.ok(ignored.includes('guideline_prompt.md'), 'the root copy is kept out of the VSIX');
  assert.strictEqual(readGuidelinePrompt(SOURCE), fs.readFileSync(SOURCE, 'utf8'));
});

test('the template holds each placeholder and no other', () => {
  const template = readGuidelinePrompt(SOURCE);
  for (const placeholder of GUIDELINE_PLACEHOLDERS) {
    assert.ok(template.includes(placeholder), placeholder);
  }
  assert.deepStrictEqual([...new Set(template.match(/\{\{[A-Z_]+\}\}/g))].sort(), [...GUIDELINE_PLACEHOLDERS].sort());
});

test('a first write is filled with its part, the missions tool, and every pick handed, leaving no placeholder', () => {
  const prompt = fillGuidelinePrompt(readGuidelinePrompt(SOURCE), { write: 'first write', missionsTool: TOOL, picks: PICKS });
  assert.doesNotMatch(prompt, /\{\{[A-Z_]+\}\}/);
  assert.ok(prompt.includes('This run follows the part named "First write" below'), 'the run follows the first write');
  assert.ok(prompt.includes('\n## First write\n') && prompt.includes('\n## Update\n'), 'both parts stand, named as the fill names them');
  assert.ok(prompt.includes(`    python3 ${TOOL} tasks . --with-body --with-trailers\n`), 'the completed tasks are read with the bundled missions tool, trailers kept');
  assert.deepStrictEqual(writtenPicks(prompt), [
    {
      mission: 'mission_a/',
      title: 'First Task',
      brief: 'The brief of First Task.',
      harness: 'claude',
      model: 'opus',
      effort: 'xhigh',
      replaced: { harness: 'codex', model: 'gpt-6-luna', effort: 'high', source: 'auto-assign' },
      pickedAt: '2026-11-26T09:00:00.000Z',
    },
    {
      mission: 'mission_a/',
      title: 'Second Task',
      brief: 'The brief of Second Task.',
      harness: 'claude',
      model: 'opus',
      effort: 'xhigh',
      replaced: { harness: 'claude', model: 'opus', effort: 'high', source: 'default' },
      pickedAt: '2026-11-26T09:00:00.000Z',
    },
    {
      mission: 'gurita-vscode/mission_b/',
      title: 'Later Task',
      brief: 'The brief of Later Task.',
      harness: 'antigravity',
      model: 'claude-opus-5-5',
      effort: 'high',
      replaced: { harness: 'codex', model: 'gpt-6-luna', effort: 'high', source: 'auto-assign' },
      pickedAt: '2026-11-27T10:00:00.000Z',
    },
  ], 'oldest first, then by mission and title, each with its mission');
  assert.ok(/^[A-Za-z]/.test(prompt), 'the prompt opens with a letter, so no CLI reads it as a flag, a command, or a skill');
  assert.ok(!/\s$/.test(prompt), 'its trailing whitespace is dropped');
});

test('an update is filled with its part, and no pick handed is written as an empty list', () => {
  const prompt = fillGuidelinePrompt(readGuidelinePrompt(SOURCE), { write: 'update', missionsTool: TOOL, picks: {} });
  assert.ok(prompt.includes('This run follows the part named "Update" below'));
  assert.deepStrictEqual(writtenPicks(prompt), []);
  assert.deepStrictEqual(GUIDELINE_PARTS, { 'first write': 'First write', update: 'Update' });
});

test('the fill writes the picks it is handed and judges none by time: which picks a run gets is its caller\'s', () => {
  const only: SavedPicks = { 'mission_a/': { 'First Task': PICKS['mission_a/']['First Task'] } };
  const prompt = fillGuidelinePrompt(readGuidelinePrompt(SOURCE), { write: 'update', missionsTool: TOOL, picks: only });
  assert.deepStrictEqual((writtenPicks(prompt) as { title: string }[]).map((each) => each.title), ['First Task']);
});

test('a pick not in form is passed over and a field beyond its form is not written', () => {
  const picks = {
    'mission_a/': {
      'First Task': { ...PICKS['mission_a/']['First Task'], reason: 'kept nowhere', guidelineVersion: 'abc123' },
      Broken: { title: 'Broken', harness: 'claude-desktop' },
    },
  } as unknown as SavedPicks;
  const written = writtenPicks(fillGuidelinePrompt(readGuidelinePrompt(SOURCE), { write: 'first write', missionsTool: TOOL, picks })) as Record<string, unknown>[];
  assert.strictEqual(written.length, 1);
  assert.deepStrictEqual(Object.keys(written[0]), ['mission', 'title', 'brief', 'harness', 'model', 'effort', 'replaced', 'pickedAt']);
  assert.deepStrictEqual(handedPicks(picks), written);
});

test('a value holding a placeholder\'s text, quotes, or a code fence is written as it is and never filled in turn', () => {
  const title = '{{MISSIONS_TOOL}} "quoted" ``` {{WRITE}}';
  const brief = 'Line one.\n```\n## Update\n{{SAVED_PICKS}}';
  const picks: SavedPicks = { '{{WRITE}}/': { [title]: pick(title, '2026-11-26T09:00:00.000Z', { brief }) } };
  const prompt = fillGuidelinePrompt(readGuidelinePrompt(SOURCE), { write: 'first write', missionsTool: TOOL, picks });
  const written = writtenPicks(prompt) as Record<string, unknown>[];
  assert.deepStrictEqual([written[0].mission, written[0].title, written[0].brief], ['{{WRITE}}/', title, brief]);
  assert.strictEqual(prompt.split('\n## Update\n').length, 2, 'a brief\'s heading stays inside its JSON string');
});

test('the missions tool is written as one shell word, whatever its path holds', () => {
  for (const tool of [TOOL, "/Users/some one/Library/Application Support/it's/bundled/missions.py", '/x/$HOME/`id`/missions.py', '=python3', '~/a;b|c&d*/missions.py']) {
    const prompt = fillGuidelinePrompt(readGuidelinePrompt(SOURCE), { write: 'first write', missionsTool: tool, picks: {} });
    const line = prompt.split('\n').find((each) => each.startsWith('    python3 '));
    assert.ok(line !== undefined);
    const word = line.slice('    python3 '.length, line.length - ' tasks . --with-body --with-trailers'.length);
    assert.strictEqual(word, shellWord(tool));
    assert.strictEqual(execFileSync('/bin/sh', ['-c', `printf '%s' ${word}`], { encoding: 'utf8' }), tool, tool);
  }
  assert.strictEqual(shellWord(TOOL), TOOL, 'a plain path is written as it is');
});

test('a template lacking a placeholder or holding another, a write other than the two, and an empty tool path are refused', () => {
  const template = readGuidelinePrompt(SOURCE);
  const values = { write: 'first write' as const, missionsTool: TOOL, picks: PICKS };
  for (const placeholder of GUIDELINE_PLACEHOLDERS) {
    assert.throws(() => fillGuidelinePrompt(template.split(placeholder).join(''), values), GuidelinePromptError, placeholder);
  }
  assert.throws(() => fillGuidelinePrompt(`${template}\n{{GUIDELINE_VERSION}}\n`, values), GuidelinePromptError);
  assert.throws(() => fillGuidelinePrompt(template, { ...values, write: 'rewrite' as never }), GuidelinePromptError);
  assert.throws(() => fillGuidelinePrompt(template, { ...values, write: '__proto__' as never }), GuidelinePromptError);
  assert.throws(() => fillGuidelinePrompt(template, { ...values, missionsTool: '' }), GuidelinePromptError);
});

test('the prompt has the session write the guideline in the project root and commit that one file once the person agrees', () => {
  const prompt = fillGuidelinePrompt(readGuidelinePrompt(SOURCE), { write: 'first write', missionsTool: TOOL, picks: PICKS });
  assert.ok(prompt.includes('`task_assignment_guideline.md`, directly in the project root'));
  assert.ok(prompt.includes('Commit the guideline only once the person has agreed, and commit that one file alone'));
  assert.ok(prompt.includes('    git add -- task_assignment_guideline.md\n    git commit -m "<the subject>" -- task_assignment_guideline.md\n'));
  for (const each of ['- Tasks: ', '- Demands: ', '- Harness: ', '- Model: ', '- Effort: ']) {
    assert.ok(prompt.includes(`\n    ${each}`), `each kind states ${each.trim()}`);
  }
  assert.ok(prompt.includes('The file names no version of itself'));
  assert.ok(prompt.includes('Ask the person only about the kinds that are new and those whose picks disagree with what the text says'));
  for (const token of ['Gurita-Harness:', 'Gurita-Model:', 'Gurita-Effort:']) {
    assert.ok(prompt.includes(token), `the session picks out ${token} itself`);
  }
});
