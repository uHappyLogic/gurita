import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  GUIDELINE_FILE,
  GUIDELINE_PARTS,
  GUIDELINE_PLACEHOLDERS,
  GUIDELINE_PROMPT_FILE,
  GuidelinePromptError,
  fillGuidelinePrompt,
  readGuidelinePrompt,
  shellWord,
} from '../guidelinePrompt';

// The prompt of the run that writes or updates the assignment guideline: the extension's own file,
// `gurita-vscode/guideline_prompt.md`, which the build copies into `bundled/`, and its fill at run
// time with the write the run makes and the bundled missions tool's path alone: the run learns from
// the completed tasks' commits and is handed no saved pick.

const EXTENSION_ROOT = path.join(__dirname, '..', '..');
const SOURCE = path.join(EXTENSION_ROOT, 'guideline_prompt.md');
const TOOL = '/home/someone/.vscode/extensions/busyminds.gurita-vscode-0.5.0/bundled/missions.py';

const PICK_MENTION = /saved pick|SAVED_PICKS|pickedAt|"replaced"|```json/i;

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

test('a first write is filled with its part and the missions tool, leaving no placeholder and handing no pick', () => {
  const prompt = fillGuidelinePrompt(readGuidelinePrompt(SOURCE), { write: 'first write', missionsTool: TOOL });
  assert.doesNotMatch(prompt, /\{\{[A-Z_]+\}\}/);
  assert.ok(prompt.includes('This run follows the part named "First write" below'), 'the run follows the first write');
  assert.ok(prompt.includes('\n## First write\n') && prompt.includes('\n## Update\n'), 'both parts stand, named as the fill names them');
  assert.ok(prompt.includes(`    python3 ${TOOL} tasks . --with-body --with-trailers\n`), 'the completed tasks are read with the bundled missions tool, trailers kept');
  assert.doesNotMatch(prompt, PICK_MENTION, 'no saved pick, pick field, or pick block stands in the prompt');
  assert.ok(prompt.includes("The guideline is written from the project's completed tasks alone."));
  assert.ok(/^[A-Za-z]/.test(prompt), 'the prompt opens with a letter, so no CLI reads it as a flag, a command, or a skill');
  assert.ok(!/\s$/.test(prompt), 'its trailing whitespace is dropped');
});

test('an update is filled with its part and hands no pick either', () => {
  const prompt = fillGuidelinePrompt(readGuidelinePrompt(SOURCE), { write: 'update', missionsTool: TOOL });
  assert.ok(prompt.includes('This run follows the part named "Update" below'));
  assert.doesNotMatch(prompt, PICK_MENTION);
  assert.deepStrictEqual(GUIDELINE_PARTS, { 'first write': 'First write', update: 'Update' });
  assert.deepStrictEqual([...GUIDELINE_PLACEHOLDERS], ['{{WRITE}}', '{{MISSIONS_TOOL}}'], 'no pick placeholder is filled');
});

test('a placeholder\'s text in the missions tool\'s path is written as it is and never filled in turn', () => {
  const tool = '/x/{{WRITE}}/missions.py';
  const prompt = fillGuidelinePrompt(readGuidelinePrompt(SOURCE), { write: 'first write', missionsTool: tool });
  assert.ok(prompt.includes(`    python3 ${shellWord(tool)} tasks . --with-body --with-trailers\n`));
  assert.ok(prompt.includes('This run follows the part named "First write" below'));
});

test('the missions tool is written as one shell word, whatever its path holds', () => {
  for (const tool of [TOOL, "/Users/some one/Library/Application Support/it's/bundled/missions.py", '/x/$HOME/`id`/missions.py', '=python3', '~/a;b|c&d*/missions.py']) {
    const prompt = fillGuidelinePrompt(readGuidelinePrompt(SOURCE), { write: 'first write', missionsTool: tool });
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
  const values = { write: 'first write' as const, missionsTool: TOOL };
  for (const placeholder of GUIDELINE_PLACEHOLDERS) {
    assert.throws(() => fillGuidelinePrompt(template.split(placeholder).join(''), values), GuidelinePromptError, placeholder);
  }
  assert.throws(() => fillGuidelinePrompt(`${template}\n{{GUIDELINE_VERSION}}\n`, values), GuidelinePromptError);
  assert.throws(() => fillGuidelinePrompt(`${template}\n{{SAVED_PICKS}}\n`, values), GuidelinePromptError, 'the pick placeholder is no longer one the fill takes');
  assert.throws(() => fillGuidelinePrompt(template, { ...values, write: 'rewrite' as never }), GuidelinePromptError);
  assert.throws(() => fillGuidelinePrompt(template, { ...values, write: '__proto__' as never }), GuidelinePromptError);
  assert.throws(() => fillGuidelinePrompt(template, { ...values, missionsTool: '' }), GuidelinePromptError);
});

test('the prompt has the session write the guideline in the project root and commit that one file once the person agrees', () => {
  const prompt = fillGuidelinePrompt(readGuidelinePrompt(SOURCE), { write: 'first write', missionsTool: TOOL });
  assert.ok(prompt.includes('`task_assignment_guideline.md`, directly in the project root'));
  assert.ok(prompt.includes('Commit the guideline only once the person has agreed, and commit that one file alone'));
  assert.ok(prompt.includes('    git add -- task_assignment_guideline.md\n    git commit -m "<the subject>" -- task_assignment_guideline.md\n'));
  for (const each of ['- Tasks: ', '- Demands: ', '- Harness: ', '- Model: ', '- Effort: ']) {
    assert.ok(prompt.includes(`\n    ${each}`), `each kind states ${each.trim()}`);
  }
  assert.ok(prompt.includes('The file names no version of itself'));
  assert.ok(prompt.includes('Ask the person only about the kinds that are new and those whose tasks disagree with what the text says'));
  assert.ok(prompt.includes("a kind's tasks disagree with the text where a task of that kind ran under another harness, model, or effort than the kind's preferred ones"), 'an update asks about kinds whose tasks ran under other values');
  for (const token of ['Gurita-Harness:', 'Gurita-Model:', 'Gurita-Effort:']) {
    assert.ok(prompt.includes(token), `the session picks out ${token} itself`);
  }
  assert.ok(prompt.includes('read them as the record of what the task ran under'), 'the three trailers are read as what the task ran under');
  assert.ok(prompt.includes('give `Gurita-Source:` no weight'), 'the source trailer weighs nothing');
});
