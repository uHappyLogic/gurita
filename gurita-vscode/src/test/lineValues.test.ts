import { test } from 'node:test';
import * as assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  CliLineHarness,
  LineForm,
  RunValues,
  claudeCodeLine,
  composeLine,
  harnessChoices,
  readForm,
  readLine,
  readPrompt,
  readSkill,
  replaceEffort,
  replaceModel,
  rewriteForm,
  rewriteHarness,
} from '../lineValues';
import { Recipe, isHeadless, parseShippedRecipes } from '../recipes';

const SHIPPED_RECIPES = path.join(__dirname, '..', '..', 'shipped_recipes.md');

/** A headless Antigravity line completing one task, as a recipe of one's own may hold it. */
const AGY_TASK_LINE = 'agy -p "/gurita:complete-task --mission <path> <Task Title>" --dangerously-skip-permissions --model "claude-opus-5-5" --effort high;';

/** A headless Codex line completing one task, naming its model with `-m` and its effort with the override. */
const CODEX_TASK_LINE = "codex exec '$gurita:complete-task --mission <path> <Task Title>' --dangerously-bypass-approvals-and-sandbox -m \"gpt-6-luna\" -c model_reasoning_effort=high;";

function shippedRecipe(name: string): Recipe {
  const recipes = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
  const found = recipes.find((recipe) => recipe.name === name);
  assert.ok(found, `no shipped recipe named ${name}`);
  return found;
}

const CLAUDE_LINE =
  'claude -p "/gurita:review-mission-requirements --mission <path>" --dangerously-skip-permissions --model "fable" --effort xhigh;';
/**
 * An interactive Claude Code line running `complete-all-tasks`, as a recipe of a person's own runs
 * it by hand now that the shipped `Complete tasks` holds no line, its button starting the task run.
 */
const CLAUDE_INTERACTIVE_LINE =
  'claude "/gurita:complete-all-tasks --mission <path>" --dangerously-skip-permissions --model "opus" --effort high; # interactive';
const AGY_LINE =
  'agy -p "/gurita:review-mission-requirements --mission <path>" --dangerously-skip-permissions --model "gemini-4-argon" --effort medium;';
const CODEX_LINE = 'codex exec "/gurita:review-mission-requirements --mission <path>" -m gpt-5.5;';
const CODEX_EFFORT_LINE =
  "codex exec '$gurita:review-mission-requirements --mission <path>' --dangerously-bypass-approvals-and-sandbox -m gpt-5.5 -c model_reasoning_effort=high;";

test('a claude, agy, or codex line yields its harness, model, and effort', () => {
  assert.deepStrictEqual(readLine(CLAUDE_LINE), { harness: 'claude', model: 'fable', effort: 'xhigh' });
  assert.deepStrictEqual(readLine(AGY_LINE), { harness: 'agy', model: 'gemini-4-argon', effort: 'medium' });
  assert.deepStrictEqual(readLine(CODEX_LINE), { harness: 'codex', model: 'gpt-5.5' });
  assert.deepStrictEqual(readLine(CODEX_EFFORT_LINE), { harness: 'codex', model: 'gpt-5.5', effort: 'high' });
});

test('a Codex line takes its model from -m and its effort from the model_reasoning_effort override, never from --model or --effort', () => {
  assert.deepStrictEqual(readLine('codex exec "/gurita:finish-mission" --model gpt-5.5 --effort high;'), { harness: 'codex' });
  assert.deepStrictEqual(readLine('codex -m "gpt-5.5" "/gurita:finish-mission"'), { harness: 'codex', model: 'gpt-5.5' });
  assert.deepStrictEqual(readLine('codex exec "/x" -c model_reasoning_effort=low;'), { harness: 'codex', effort: 'low' });
});

test('a Codex effort is read from -c and --config in every spelling, a quoted TOML level without its quotes', () => {
  for (const [line, effort] of [
    ['codex exec "/x" -m gpt-5.5 --config model_reasoning_effort=medium;', 'medium'],
    ['codex exec "/x" -m gpt-5.5 --config=model_reasoning_effort=xhigh;', 'xhigh'],
    ['codex exec "/x" -m gpt-5.5 -c=model_reasoning_effort=low;', 'low'],
    ['codex exec "/x" -m gpt-5.5 -c \'model_reasoning_effort="high"\';', 'high'],
    ['codex exec "/x" -m gpt-5.5 -c "model_reasoning_effort=\'minimal\'";', 'minimal'],
    ['codex exec "/x" -m gpt-5.5 -c "model_reasoning_effort = high";', 'high'],
  ]) {
    assert.deepStrictEqual(readLine(line), { harness: 'codex', model: 'gpt-5.5', effort }, line);
  }
});

test('a Codex override of another key, an empty level, or one inside the prompt carries no effort, and the last override wins', () => {
  assert.deepStrictEqual(readLine('codex exec "/x" -m gpt-5.5 -c model_verbosity=high -c sandbox_mode=read-only;'), { harness: 'codex', model: 'gpt-5.5' });
  assert.deepStrictEqual(readLine('codex exec "/x" -m gpt-5.5 -c model_reasoning_effort=;'), { harness: 'codex', model: 'gpt-5.5' });
  assert.deepStrictEqual(readLine('codex exec "/x" -m gpt-5.5 -c;'), { harness: 'codex', model: 'gpt-5.5' });
  assert.deepStrictEqual(readLine('codex exec "/x -c model_reasoning_effort=high" -m gpt-5.5;'), { harness: 'codex', model: 'gpt-5.5' });
  assert.deepStrictEqual(readLine('codex exec "/x" -c model_reasoning_effort=high; codex -c model_reasoning_effort=low'), { harness: 'codex', effort: 'high' });
  assert.deepStrictEqual(
    readLine('codex exec "/x" -c model_reasoning_effort=low -c model_verbosity=high --config model_reasoning_effort=high;'),
    { harness: 'codex', effort: 'high' },
  );
  assert.deepStrictEqual(readLine('claude -p "/x" -c model_reasoning_effort=high;'), { harness: 'claude' }, 'claude and agy read no override');
});

test('replacing a Codex effort rewrites only the level, in the spelling and quoting it was written in', () => {
  assert.strictEqual(
    replaceEffort(CODEX_EFFORT_LINE, 'xhigh'),
    "codex exec '$gurita:review-mission-requirements --mission <path>' --dangerously-bypass-approvals-and-sandbox -m gpt-5.5 -c model_reasoning_effort=xhigh;",
  );
  assert.strictEqual(replaceEffort('codex exec "/x" --config=model_reasoning_effort=low;', 'medium'), 'codex exec "/x" --config=model_reasoning_effort=medium;');
  assert.strictEqual(replaceEffort('codex exec "/x" -c \'model_reasoning_effort="high"\';', 'low'), 'codex exec "/x" -c \'model_reasoning_effort="low"\';');
  assert.strictEqual(replaceEffort('codex exec "/x" -c "model_reasoning_effort = high";', 'low'), 'codex exec "/x" -c "model_reasoning_effort = low";');
  assert.strictEqual(
    replaceEffort('codex exec "/x" -c model_reasoning_effort=low -c model_verbosity=high --config model_reasoning_effort=high;', 'medium'),
    'codex exec "/x" -c model_reasoning_effort=low -c model_verbosity=high --config model_reasoning_effort=medium;',
    'of an override written twice the last is replaced',
  );
  assert.strictEqual(replaceModel(CODEX_EFFORT_LINE, 'gpt-5.5-mini'), CODEX_EFFORT_LINE.replace('-m gpt-5.5', '-m gpt-5.5-mini'), 'the model is replaced apart from the effort');
});

test('claude and agy take no model from -m', () => {
  assert.deepStrictEqual(readLine('claude -p "/gurita:finish-mission" -m opus --effort high;'), { harness: 'claude', effort: 'high' });
});

test('a line without --model or --effort yields its harness and whichever flag it holds', () => {
  assert.deepStrictEqual(readLine('claude -p "/gurita:finish-mission --mission <path>";'), { harness: 'claude' });
  assert.deepStrictEqual(readLine('agy -p "/gurita:finish-mission" --effort high;'), { harness: 'agy', effort: 'high' });
  assert.deepStrictEqual(readLine('claude "/gurita:discuss-new-mission-idea" --model opus; # interactive'), { harness: 'claude', model: 'opus' });
});

test('a shell step and an unknown command carry no value', () => {
  assert.strictEqual(readLine('git pull --rebase;'), undefined);
  assert.strictEqual(readLine('gemini -p "/review" --model "gemini-4-argon" --effort high;'), undefined);
  assert.strictEqual(readLine('echo claude --model fable;'), undefined);
  assert.strictEqual(readLine(''), undefined);
});

test('flags inside the quoted prompt or after the closing ; are never read', () => {
  assert.deepStrictEqual(readLine('claude -p "/gurita:x --model opus --effort max" --model fable;'), { harness: 'claude', model: 'fable' });
  assert.deepStrictEqual(readLine("claude -p '--effort low' --effort high; # --model opus"), { harness: 'claude', effort: 'high' });
  assert.deepStrictEqual(readLine('claude -p "/x"; agy --model gemini-4-argon --effort medium;'), { harness: 'claude' });
});

test('the --flag=value form is read, an empty or missing value carries nothing, and the last flag wins', () => {
  assert.deepStrictEqual(readLine('claude -p "/x" --model=opus --effort="high";'), { harness: 'claude', model: 'opus', effort: 'high' });
  assert.deepStrictEqual(readLine('claude -p "/x" --model "" --effort'), { harness: 'claude' });
  assert.deepStrictEqual(readLine('claude -p "/x" --model fable --model opus;'), { harness: 'claude', model: 'opus' });
});

test('replacing a model or effort keeps the rest of the line as written and the value quoted as before', () => {
  assert.strictEqual(
    replaceModel(CLAUDE_LINE, 'opus'),
    'claude -p "/gurita:review-mission-requirements --mission <path>" --dangerously-skip-permissions --model "opus" --effort xhigh;',
  );
  assert.strictEqual(
    replaceEffort(CLAUDE_LINE, 'high'),
    'claude -p "/gurita:review-mission-requirements --mission <path>" --dangerously-skip-permissions --model "fable" --effort high;',
  );
  assert.strictEqual(
    replaceModel(AGY_LINE, 'claude-opus-5-5'),
    'agy -p "/gurita:review-mission-requirements --mission <path>" --dangerously-skip-permissions --model "claude-opus-5-5" --effort medium;',
  );
  assert.strictEqual(replaceModel(CODEX_LINE, 'gpt-5.5-mini'), 'codex exec "/gurita:review-mission-requirements --mission <path>" -m gpt-5.5-mini;');
  assert.strictEqual(replaceModel("claude -p '/x' --model 'fable';", 'opus'), "claude -p '/x' --model 'opus';");
  assert.strictEqual(replaceEffort('claude -p "/x" --effort=high;', 'max'), 'claude -p "/x" --effort=max;');
  assert.strictEqual(replaceModel('claude -p "/x" --model fable;', 'my model'), 'claude -p "/x" --model "my model";');
  assert.strictEqual(
    replaceModel('claude "/gurita:x" --model "fable" --effort xhigh; # interactive', 'sonnet'),
    'claude "/gurita:x" --model "sonnet" --effort xhigh; # interactive',
  );
});

test('a value the line does not carry is never inserted', () => {
  assert.strictEqual(replaceModel('claude -p "/x" --effort high;', 'opus'), undefined);
  assert.strictEqual(replaceEffort('claude -p "/x" --model opus;', 'high'), undefined);
  assert.strictEqual(replaceEffort(CODEX_LINE, 'high'), undefined);
  assert.strictEqual(replaceEffort('codex exec "/x" -m gpt-5.5 -c model_verbosity=high;', 'high'), undefined);
  assert.strictEqual(replaceEffort('codex exec "/x" --effort high;', 'low'), undefined);
  assert.strictEqual(replaceModel('claude -p "/x --model opus";', 'fable'), undefined);
  assert.strictEqual(replaceModel('git pull --model x;', 'opus'), undefined);
});

test('an empty replacement value is refused', () => {
  assert.throws(() => replaceModel(CLAUDE_LINE, ''));
  assert.throws(() => replaceEffort(CLAUDE_LINE, ''));
  assert.throws(() => replaceEffort(CODEX_EFFORT_LINE, ''));
});

test("the skill a line runs is read from its first command's arguments, a line of no known harness running none", () => {
  assert.strictEqual(readSkill('claude -p "/gurita:specify-mission-starting-state --mission <path>" --model "fable" --effort xhigh;'), 'specify-mission-starting-state');
  assert.strictEqual(readSkill('agy -i "/gurita:complete-all-tasks --mission <path>" --model "claude-opus-5-5" --effort high; # interactive'), 'complete-all-tasks');
  assert.strictEqual(readSkill("codex exec '$gurita:complete-task --mission <path> <Task Title>';"), 'complete-task');
  assert.strictEqual(readSkill('echo "/gurita:finish-mission"'), undefined, 'a shell step runs no skill');
  assert.strictEqual(readSkill('claude -p "Summarize" --model "opus";'), undefined);
  assert.strictEqual(readSkill('claude --version; echo "/gurita:finish-mission"'), undefined, 'a skill after the closing `;` is not read');
});

/** The Antigravity and Claude Code lists a harness pick rewrites with, as the shipped lines give them. */
const AGY_OFFER = { models: ['gemini-4-argon', 'claude-opus-5-5'], efforts: ['medium', 'high'] };
const CLAUDE_OFFER = { models: ['fable', 'opus', 'sonnet'], efforts: ['xhigh', 'high', 'medium'] };
/** The Codex lists a harness pick onto Codex rewrites with. */
const CODEX_OFFER = { models: ['gpt-5.5', 'gpt-5.4'], efforts: ['high', 'medium', 'low'] };

test('a harness pick rewrites a claude line onto agy in both forms, keeping its prompt, taking the first model, and keeping an offered effort', () => {
  const headless = shippedRecipe('Review requirements').variants[0].lines[0];
  assert.strictEqual(headless, 'claude -p "/gurita:specify-mission-starting-state --mission <path>" --dangerously-skip-permissions --model "fable" --effort xhigh;');
  assert.strictEqual(
    rewriteHarness(headless, 'agy', AGY_OFFER),
    'agy -p "/gurita:specify-mission-starting-state --mission <path>" --dangerously-skip-permissions --model "gemini-4-argon" --effort medium;',
    'an effort the harness does not offer becomes its first listed effort',
  );
  const interactive = CLAUDE_INTERACTIVE_LINE;
  assert.strictEqual(
    rewriteHarness(interactive, 'agy', AGY_OFFER),
    'agy -i "/gurita:complete-all-tasks --mission <path>" --dangerously-skip-permissions --model "gemini-4-argon" --effort high; # interactive',
    'an interactive line gains -i and keeps an effort the harness offers',
  );
});

test('a harness pick rewrites an agy line onto claude in both forms', () => {
  const headless = AGY_TASK_LINE;
  assert.strictEqual(
    rewriteHarness(headless, 'claude', CLAUDE_OFFER),
    'claude -p "/gurita:complete-task --mission <path> <Task Title>" --dangerously-skip-permissions --model "fable" --effort high;',
  );
  const interactive = 'agy -i "/gurita:complete-all-tasks --mission <path>" --dangerously-skip-permissions --model "claude-opus-5-5" --effort high; # interactive';
  assert.strictEqual(
    rewriteHarness(interactive, 'claude', { models: ['opus'], efforts: ['xhigh'] }),
    'claude "/gurita:complete-all-tasks --mission <path>" --dangerously-skip-permissions --model "opus" --effort xhigh; # interactive',
    'an interactive agy line loses its -i, and an effort not offered becomes the first listed',
  );
});

test('every shipped claude or agy line with both flags rewrites onto the other harness and back to itself, its form, skill, and other words kept', () => {
  const recipes = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
  const lines = recipes.flatMap((recipe) => recipe.variants.flatMap((variant) => variant.lines));
  let rewritten = 0;
  for (const line of lines) {
    const read = readLine(line);
    if (read?.harness === 'codex') {
      continue;
    }
    if (read === undefined || read.model === undefined || read.effort === undefined) {
      assert.strictEqual(rewriteHarness(line, 'agy', AGY_OFFER), undefined, line);
      assert.strictEqual(rewriteHarness(line, 'codex', CODEX_OFFER), undefined, line);
      continue;
    }
    const other = read.harness === 'claude' ? 'agy' : 'claude';
    const offer = other === 'agy' ? AGY_OFFER : CLAUDE_OFFER;
    const changed = rewriteHarness(line, other, offer);
    assert.ok(changed !== undefined, line);
    assert.deepStrictEqual(readLine(changed), {
      harness: other,
      model: offer.models[0],
      effort: offer.efforts.includes(read.effort) ? read.effort : offer.efforts[0],
    }, changed);
    assert.strictEqual(isHeadless(changed), isHeadless(line), `the form is kept: ${changed}`);
    assert.strictEqual(readSkill(changed), readSkill(line));
    assert.strictEqual(changed.endsWith('; # interactive'), line.endsWith('; # interactive'));
    assert.ok(changed.includes('--dangerously-skip-permissions'));
    assert.strictEqual(rewriteHarness(changed, read.harness, { models: [read.model], efforts: [read.effort] }), line, 'the way back gives the line as written');
    rewritten++;
  }
  assert.ok(rewritten >= 10, `only ${rewritten} shipped lines were rewritten`);
});

test('a harness pick leaves a line on the picked harness as it is, rewrites no other line, and refuses an empty offer', () => {
  assert.strictEqual(rewriteHarness(CLAUDE_LINE, 'claude', CLAUDE_OFFER), CLAUDE_LINE);
  assert.strictEqual(rewriteHarness(CODEX_EFFORT_LINE, 'codex', CODEX_OFFER), CODEX_EFFORT_LINE);
  assert.strictEqual(rewriteHarness('codex "/gurita:finish-mission" -m gpt-5.5;', 'claude', CLAUDE_OFFER), undefined, 'a Codex line not opening codex exec keeps its harness');
  assert.strictEqual(rewriteHarness("codex exec '$gurita:finish-mission' -c model_reasoning_effort=high;", 'claude', CLAUDE_OFFER), undefined, 'and so does one without -m');
  assert.strictEqual(rewriteHarness('claude -p "/gurita:finish-mission" --model opus;', 'agy', AGY_OFFER), undefined, 'a line without both flags');
  assert.strictEqual(rewriteHarness('git pull --model x --effort y;', 'agy', AGY_OFFER), undefined);
  assert.strictEqual(
    rewriteHarness("claude -p '/x' --model=fable --effort high;", 'agy', AGY_OFFER),
    "agy -p '/x' --model=gemini-4-argon --effort high;",
    'the value forms are kept as written',
  );
  assert.throws(() => rewriteHarness(CLAUDE_LINE, 'agy', { models: [], efforts: ['high'] }), /offers no model/);
  assert.throws(() => rewriteHarness(CLAUDE_LINE, 'agy', { models: ['gemini-4-argon'], efforts: [] }), /offers no effort/);
});

/** An interactive Antigravity line and the bare interactive Codex line it switches to. */
const AGY_INTERACTIVE_LINE = 'agy -i "/gurita:complete-all-tasks --mission <path>" --dangerously-skip-permissions --model "claude-opus-5-5" --effort high; # interactive';
const CODEX_INTERACTIVE_LINE = "codex '$gurita:complete-all-tasks --mission <path>' --dangerously-bypass-approvals-and-sandbox -m \"gpt-5.5\" -c model_reasoning_effort=high; # interactive";

test('a harness pick onto Codex is offered on headless and interactive lines, and a codex exec or bare codex line is offered every harness', () => {
  assert.deepStrictEqual(harnessChoices(CLAUDE_LINE), ['claude', 'agy', 'codex']);
  assert.deepStrictEqual(harnessChoices(AGY_LINE), ['claude', 'agy', 'codex']);
  assert.deepStrictEqual(harnessChoices(CODEX_LINE), ['claude', 'agy', 'codex'], 'a codex exec line without the effort override');
  assert.deepStrictEqual(harnessChoices(CODEX_EFFORT_LINE), ['claude', 'agy', 'codex']);
  const interactive = CLAUDE_INTERACTIVE_LINE;
  assert.deepStrictEqual(harnessChoices(interactive), ['claude', 'agy', 'codex'], 'an interactive line is offered Codex');
  assert.deepStrictEqual(harnessChoices(AGY_INTERACTIVE_LINE), ['claude', 'agy', 'codex']);
  assert.deepStrictEqual(harnessChoices(CODEX_INTERACTIVE_LINE), ['claude', 'agy', 'codex'], 'a bare codex line');
  assert.deepStrictEqual(harnessChoices("codex '$gurita:finish-mission' -m gpt-5.5; # interactive"), ['claude', 'agy', 'codex'], 'one without the override');
  assert.strictEqual(harnessChoices('codex "/gurita:finish-mission" -m gpt-5.5;'), undefined, 'a Codex line invoking its skill as /gurita:');
  assert.strictEqual(harnessChoices("codex resume '$gurita:finish-mission' -m gpt-5.5;"), undefined, 'a Codex subcommand other than exec');
  assert.strictEqual(harnessChoices("codex '$gurita:finish-mission' -c model_reasoning_effort=high; # interactive"), undefined, 'a bare codex line without -m');
  assert.strictEqual(harnessChoices('claude -p "/gurita:finish-mission" --model opus;'), undefined, 'a line without both flags');
  assert.strictEqual(harnessChoices('git pull'), undefined);
});

test('an interactive claude or agy line switched to Codex becomes a bare codex line, its -i dropped and its # interactive mark kept', () => {
  const interactive = CLAUDE_INTERACTIVE_LINE;
  const changed = rewriteHarness(interactive, 'codex', CODEX_OFFER) as string;
  assert.strictEqual(changed, CODEX_INTERACTIVE_LINE, 'no exec, the prompt single-quoted as $gurita:, the bypass flag, -m, and the override');
  assert.deepStrictEqual(readLine(changed), { harness: 'codex', model: 'gpt-5.5', effort: 'high' });
  assert.strictEqual(readSkill(changed), 'complete-all-tasks');
  assert.ok(!isHeadless(changed), 'the switched line stays interactive');
  assert.strictEqual(rewriteHarness(AGY_INTERACTIVE_LINE, 'codex', CODEX_OFFER), CODEX_INTERACTIVE_LINE, 'the -i an agy line carried is dropped');
  assert.strictEqual(
    rewriteHarness('agy -i "/gurita:discuss-new-task --mission <path> <issue>" --model=claude-opus-5-5 --effort=medium; # interactive', 'codex', CODEX_OFFER),
    "codex '$gurita:discuss-new-task --mission <path> <issue>' -m gpt-5.5 -c model_reasoning_effort=medium; # interactive",
    'a flag written with = is written as its own words, and an offered effort kept',
  );
  assert.strictEqual(
    rewriteHarness('claude "/gurita:discuss-in-mission-context --mission <path> it\'s" --model opus --effort xhigh; # interactive', 'codex', CODEX_OFFER),
    'codex "\\$gurita:discuss-in-mission-context --mission <path> it\'s" -m gpt-5.5 -c model_reasoning_effort=high; # interactive',
    'a prompt holding a single quote is double-quoted, its $ escaped, and an effort not offered becomes the first listed',
  );
});

test('a bare interactive codex line switched back gives claude "…" or agy -i "…", and every interactive shipped line survives the round trip from both harnesses', () => {
  assert.strictEqual(
    rewriteHarness(CODEX_INTERACTIVE_LINE, 'claude', { models: ['opus'], efforts: ['xhigh', 'high'] }),
    'claude "/gurita:complete-all-tasks --mission <path>" --dangerously-skip-permissions --model "opus" --effort high; # interactive',
  );
  assert.strictEqual(rewriteHarness(CODEX_INTERACTIVE_LINE, 'agy', { models: ['claude-opus-5-5'], efforts: ['high'] }), AGY_INTERACTIVE_LINE);
  assert.strictEqual(
    rewriteHarness("codex '$gurita:finish-mission --mission <path>' -m gpt-5.5; # interactive", 'agy', AGY_OFFER),
    'agy -i "/gurita:finish-mission --mission <path>" --model gemini-4-argon --effort medium; # interactive',
    'a bare codex line without the override takes the first listed effort',
  );
  assert.throws(() => rewriteHarness(CODEX_INTERACTIVE_LINE, 'claude', { models: ['opus'], efforts: [] }), /claude effort list offers no effort/);
  const recipes = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
  const lines = recipes.flatMap((recipe) => recipe.variants.flatMap((variant) => variant.lines));
  let rewritten = 0;
  for (const line of lines) {
    const read = readLine(line);
    if (read === undefined || read.harness === 'codex' || read.model === undefined || read.effort === undefined || isHeadless(line)) {
      continue;
    }
    const other = read.harness === 'claude' ? 'agy' : 'claude';
    const otherLine = rewriteHarness(line, other, other === 'agy' ? AGY_OFFER : CLAUDE_OFFER) as string;
    const otherRead = readLine(otherLine) as { harness: 'claude' | 'agy'; model: string; effort: string };
    for (const [from, fromRead] of [[line, read], [otherLine, otherRead]] as const) {
      const codex = rewriteHarness(from, 'codex', CODEX_OFFER);
      assert.ok(codex !== undefined, from);
      assert.ok(codex.startsWith("codex '$gurita:") && !codex.startsWith('codex exec'), codex);
      assert.ok(!/ -i /.test(codex.split(';')[0]), `no -i is kept: ${codex}`);
      assert.ok(codex.includes(' --dangerously-bypass-approvals-and-sandbox ') && !codex.includes('--dangerously-skip-permissions'), codex);
      assert.ok(codex.endsWith('; # interactive'), codex);
      assert.ok(!isHeadless(codex), codex);
      assert.strictEqual(readSkill(codex), readSkill(from));
      assert.deepStrictEqual(readLine(codex), {
        harness: 'codex',
        model: CODEX_OFFER.models[0],
        effort: CODEX_OFFER.efforts.includes(fromRead.effort as string) ? fromRead.effort : CODEX_OFFER.efforts[0],
      }, codex);
      const back = rewriteHarness(codex, fromRead.harness, { models: [fromRead.model as string], efforts: [fromRead.effort as string] });
      assert.strictEqual(back, from, 'the way back gives the line as written');
      rewritten++;
    }
  }
  assert.ok(rewritten >= 4, `only ${rewritten} interactive lines were rewritten`);
});

test('a switch of an interactive line to Codex refuses an empty model list and writes no effort override for an empty effort list', () => {
  const interactive = CLAUDE_INTERACTIVE_LINE;
  assert.throws(() => rewriteHarness(interactive, 'codex', { models: [], efforts: ['high'] }), /codex model list offers no model/);
  const bare = rewriteHarness(AGY_INTERACTIVE_LINE, 'codex', { models: ['gpt-5.5'], efforts: [] }) as string;
  assert.strictEqual(bare, "codex '$gurita:complete-all-tasks --mission <path>' --dangerously-bypass-approvals-and-sandbox -m \"gpt-5.5\"; # interactive");
  assert.deepStrictEqual(readLine(bare), { harness: 'codex', model: 'gpt-5.5' }, 'the line runs at the default effort');
  assert.strictEqual(rewriteHarness(bare, 'agy', { models: ['claude-opus-5-5'], efforts: ['high', 'medium'] }), AGY_INTERACTIVE_LINE, 'switched back, the line takes the first listed effort');
});

test('a headless claude or agy line switched to Codex becomes a codex exec line with the bypass flag, -m, and the effort override', () => {
  assert.strictEqual(
    rewriteHarness(CLAUDE_LINE, 'codex', CODEX_OFFER),
    "codex exec '$gurita:review-mission-requirements --mission <path>' --dangerously-bypass-approvals-and-sandbox -m \"gpt-5.5\" -c model_reasoning_effort=high;",
    'an effort Codex does not offer becomes its first listed effort',
  );
  assert.strictEqual(
    rewriteHarness(AGY_LINE, 'codex', CODEX_OFFER),
    "codex exec '$gurita:review-mission-requirements --mission <path>' --dangerously-bypass-approvals-and-sandbox -m \"gpt-5.5\" -c model_reasoning_effort=medium;",
    'an effort Codex offers is kept',
  );
  const changed = rewriteHarness(AGY_TASK_LINE, 'codex', CODEX_OFFER) as string;
  assert.strictEqual(
    changed,
    "codex exec '$gurita:complete-task --mission <path> <Task Title>' --dangerously-bypass-approvals-and-sandbox -m \"gpt-5.5\" -c model_reasoning_effort=high;",
  );
  assert.deepStrictEqual(readLine(changed), { harness: 'codex', model: 'gpt-5.5', effort: 'high' });
  assert.strictEqual(readSkill(changed), 'complete-task');
  assert.ok(isHeadless(changed), 'the switched line stays headless');
  assert.strictEqual(
    rewriteHarness('claude --print "/gurita:finish-mission --mission <path>" --model=opus --effort=high;', 'codex', CODEX_OFFER),
    "codex exec '$gurita:finish-mission --mission <path>' -m gpt-5.5 -c model_reasoning_effort=high;",
    '--print is dropped too, and a flag written with = is written as its own words',
  );
  assert.strictEqual(
    rewriteHarness('claude -p "/gurita:discuss-in-mission-context --mission <path> it\'s" --model opus --effort high;', 'codex', CODEX_OFFER),
    'codex exec "\\$gurita:discuss-in-mission-context --mission <path> it\'s" -m gpt-5.5 -c model_reasoning_effort=high;',
    'a prompt holding a single quote is double-quoted, its $ escaped',
  );
});

test('a codex exec line switched back to Claude Code or Antigravity keeps or maps its effort, and every headless shipped line survives the round trip', () => {
  assert.strictEqual(
    rewriteHarness(CODEX_EFFORT_LINE, 'claude', CLAUDE_OFFER),
    'claude -p "/gurita:review-mission-requirements --mission <path>" --dangerously-skip-permissions --model fable --effort high;',
    'an effort Claude Code offers is kept',
  );
  assert.strictEqual(
    rewriteHarness(CODEX_EFFORT_LINE, 'agy', { models: ['gemini-4-argon'], efforts: ['medium'] }),
    'agy -p "/gurita:review-mission-requirements --mission <path>" --dangerously-skip-permissions --model gemini-4-argon --effort medium;',
    'an effort Antigravity does not offer becomes its first listed',
  );
  assert.strictEqual(
    rewriteHarness(CODEX_LINE, 'agy', AGY_OFFER),
    'agy -p "/gurita:review-mission-requirements --mission <path>" --model gemini-4-argon --effort medium;',
    'a Codex line written without the override takes the first listed effort',
  );
  assert.throws(() => rewriteHarness(CODEX_EFFORT_LINE, 'claude', { models: ['fable'], efforts: [] }), /claude effort list offers no effort/);
  assert.throws(() => rewriteHarness(CODEX_EFFORT_LINE, 'agy', { models: [], efforts: ['high'] }), /agy model list offers no model/);
  const recipes = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
  const lines = recipes.flatMap((recipe) => recipe.variants.flatMap((variant) => variant.lines));
  let rewritten = 0;
  for (const line of lines) {
    const read = readLine(line);
    if (read === undefined || read.harness === 'codex' || read.model === undefined || read.effort === undefined || !isHeadless(line)) {
      continue;
    }
    const codex = rewriteHarness(line, 'codex', CODEX_OFFER);
    assert.ok(codex !== undefined, line);
    assert.ok(codex.startsWith("codex exec '$gurita:"), codex);
    assert.ok(codex.includes(' --dangerously-bypass-approvals-and-sandbox ') && !codex.includes('--dangerously-skip-permissions'), codex);
    assert.deepStrictEqual(readLine(codex), {
      harness: 'codex',
      model: CODEX_OFFER.models[0],
      effort: CODEX_OFFER.efforts.includes(read.effort) ? read.effort : CODEX_OFFER.efforts[0],
    }, codex);
    assert.strictEqual(readSkill(codex), readSkill(line));
    assert.ok(isHeadless(codex), codex);
    const back = rewriteHarness(codex, read.harness, { models: [read.model], efforts: [read.effort] });
    assert.strictEqual(back, line, 'the way back gives the line as written');
    rewritten++;
  }
  assert.ok(rewritten >= 10, `only ${rewritten} shipped lines were rewritten`);
  const claude = rewriteHarness(CODEX_TASK_LINE, 'claude', { models: ['opus'], efforts: ['high'] }) as string;
  assert.strictEqual(claude, 'claude -p "/gurita:complete-task --mission <path> <Task Title>" --dangerously-skip-permissions --model "opus" --effort high;');
  assert.strictEqual(
    rewriteHarness(claude, 'codex', { models: ['gpt-6-luna'], efforts: ['high'] }),
    CODEX_TASK_LINE,
    'a codex exec line switched to Claude Code and back is given back as written',
  );
});

test('a switch to Codex refuses an empty model list and writes no effort override for an empty effort list', () => {
  assert.throws(() => rewriteHarness(CLAUDE_LINE, 'codex', { models: [], efforts: ['high'] }), /codex model list offers no model/);
  const bare = rewriteHarness(CLAUDE_LINE, 'codex', { models: ['gpt-5.5'], efforts: [] }) as string;
  assert.strictEqual(
    bare,
    "codex exec '$gurita:review-mission-requirements --mission <path>' --dangerously-bypass-approvals-and-sandbox -m \"gpt-5.5\";",
  );
  assert.deepStrictEqual(readLine(bare), { harness: 'codex', model: 'gpt-5.5' }, 'the line runs at the default effort');
  assert.strictEqual(
    rewriteHarness(bare, 'claude', { models: ['fable'], efforts: ['xhigh', 'high'] }),
    CLAUDE_LINE,
    'switched back, the line takes the first listed effort',
  );
});

/** The Claude Desktop line the interactive `complete-all-tasks` line rewrites onto. */
const DESKTOP_LINE = 'claude-desktop "/gurita:complete-all-tasks --mission <path>"; # interactive';

test('a line opening with claude-desktop reads as a Claude Desktop line with its quoted prompt and skill, and carries no model or effort', () => {
  assert.deepStrictEqual(readLine(DESKTOP_LINE), { harness: 'claude-desktop' });
  assert.strictEqual(readSkill(DESKTOP_LINE), 'complete-all-tasks');
  assert.ok(!isHeadless(DESKTOP_LINE), 'it stays interactive');
  assert.deepStrictEqual(
    readLine('claude-desktop "/gurita:discuss-new-mission-idea <idea description>" --dangerously-skip-permissions --model "fable" --effort xhigh; # interactive'),
    { harness: 'claude-desktop' },
    'flags a Desktop line still holds carry no value',
  );
  assert.strictEqual(readSkill("claude-desktop '/gurita:discuss-in-mission-context --mission <path> <question>'; # interactive"), 'discuss-in-mission-context');
  assert.strictEqual(replaceModel('claude-desktop "/gurita:x" --model opus; # interactive', 'fable'), undefined);
  assert.strictEqual(replaceEffort('claude-desktop "/gurita:x" --effort high; # interactive', 'low'), undefined);
  assert.strictEqual(harnessChoices(DESKTOP_LINE), undefined, 'a Desktop line is given no harness choices');
});

test('claude-desktop is matched by exact equality, a word only like it naming no harness', () => {
  for (const line of [
    'claude-desktops "/gurita:complete-all-tasks"; # interactive',
    'Claude-Desktop "/gurita:complete-all-tasks"; # interactive',
    'claude-desktop=x "/gurita:complete-all-tasks"; # interactive',
    '@claude-desktop "/gurita:complete-all-tasks"; # interactive',
    'echo claude-desktop "/gurita:complete-all-tasks";',
  ]) {
    assert.strictEqual(readLine(line), undefined, line);
    assert.strictEqual(readSkill(line), undefined, line);
  }
  assert.deepStrictEqual(readLine('"claude-desktop" "/gurita:x"; # interactive'), { harness: 'claude-desktop' }, 'the word as the shell reads it');
});

test('an interactive claude line rewritten onto Claude Desktop keeps its prompt and its # interactive mark and drops --model, --effort, and the bypass flag', () => {
  const interactive = CLAUDE_INTERACTIVE_LINE;
  const changed = rewriteHarness(interactive, 'claude-desktop', CLAUDE_OFFER) as string;
  assert.strictEqual(changed, DESKTOP_LINE);
  assert.deepStrictEqual(readLine(changed), { harness: 'claude-desktop' });
  assert.strictEqual(readSkill(changed), 'complete-all-tasks');
  assert.ok(!isHeadless(changed));
  assert.strictEqual(rewriteHarness(interactive, 'claude-desktop', { models: [], efforts: [] }), DESKTOP_LINE, 'the offer is not read');
  assert.strictEqual(
    rewriteHarness("claude '/gurita:discuss-new-task --mission <path> <issue>' --model=opus --add-dir ../x --effort=high --dangerously-skip-permissions; # interactive", 'claude-desktop', CLAUDE_OFFER),
    "claude-desktop '/gurita:discuss-new-task --mission <path> <issue>' --add-dir ../x; # interactive",
    'flags written with = are dropped, the prompt kept as written, and every other word kept',
  );
});

test('an interactive agy -i line rewritten onto Claude Desktop loses its -i and every value Desktop does not take', () => {
  assert.strictEqual(rewriteHarness(AGY_INTERACTIVE_LINE, 'claude-desktop', AGY_OFFER), DESKTOP_LINE);
  assert.strictEqual(
    rewriteHarness('agy -i "/gurita:discuss-new-mission-idea <idea description>" --model "gemini-4-argon" --effort medium; # interactive', 'claude-desktop', AGY_OFFER),
    'claude-desktop "/gurita:discuss-new-mission-idea <idea description>"; # interactive',
  );
});

test('a bare interactive codex line rewritten onto Claude Desktop is invoked as /gurita: and double-quoted, -m, the effort override, and the bypass flag dropped', () => {
  assert.strictEqual(rewriteHarness(CODEX_INTERACTIVE_LINE, 'claude-desktop', CODEX_OFFER), DESKTOP_LINE);
  assert.strictEqual(
    rewriteHarness("codex '$gurita:finish-mission --mission <path>' -m gpt-5.5; # interactive", 'claude-desktop', CODEX_OFFER),
    'claude-desktop "/gurita:finish-mission --mission <path>"; # interactive',
    'a line without the override',
  );
  assert.strictEqual(
    rewriteHarness('codex "\\$gurita:discuss-in-mission-context --mission <path> it\'s" -m gpt-5.5 -c sandbox_mode=read-only --config=model_reasoning_effort=high; # interactive', 'claude-desktop', CODEX_OFFER),
    'claude-desktop "/gurita:discuss-in-mission-context --mission <path> it\'s" -c sandbox_mode=read-only; # interactive',
    'an override of another key is kept',
  );
});

test('every shipped interactive line rewrites onto Claude Desktop from Claude Code, Antigravity, and Codex alike', () => {
  const lines = [
    ...new Set(
      parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES)
        .flatMap((recipe) => recipe.variants.flatMap((variant) => variant.lines))
        .filter((line) => line.startsWith('claude ') && !isHeadless(line)),
    ),
  ];
  assert.ok(lines.length >= 5, 'the shipped recipes hold interactive claude lines');
  for (const line of lines) {
    const desktop = rewriteHarness(line, 'claude-desktop', CLAUDE_OFFER) as string;
    const asked = /^claude ("[^"]*")/.exec(line);
    assert.ok(asked, line);
    assert.strictEqual(desktop, `claude-desktop ${asked[1]}; # interactive`, line);
    assert.strictEqual(readSkill(desktop), readSkill(line), line);
    for (const [harness, offer] of [['agy', AGY_OFFER], ['codex', CODEX_OFFER]] as const) {
      const other = rewriteHarness(line, harness, offer) as string;
      assert.strictEqual(rewriteHarness(other, 'claude-desktop', offer), desktop, `${harness}: ${other}`);
    }
  }
});

test('a headless line rewritten onto Claude Desktop is made interactive, its -p, exec, model, effort, and bypass flag dropped and the # interactive mark added', () => {
  const finish = shippedRecipe('Finish mission').variants[0].lines[0];
  assert.strictEqual(finish, 'claude -p "/gurita:finish-mission --mission <path>" --dangerously-skip-permissions --model "opus" --effort high;');
  const desktop = rewriteHarness(finish, 'claude-desktop', { models: [], efforts: [] }) as string;
  assert.strictEqual(desktop, 'claude-desktop "/gurita:finish-mission --mission <path>"; # interactive');
  assert.deepStrictEqual(readLine(desktop), { harness: 'claude-desktop' });
  assert.ok(!isHeadless(desktop), 'the Desktop line is interactive');
  const review = 'claude-desktop "/gurita:review-mission-requirements --mission <path>"; # interactive';
  assert.strictEqual(rewriteHarness(CLAUDE_LINE, 'claude-desktop', CLAUDE_OFFER), review, 'a headless claude -p line');
  assert.strictEqual(rewriteHarness(AGY_LINE, 'claude-desktop', AGY_OFFER), review, 'a headless agy -p line');
  assert.strictEqual(rewriteHarness(CODEX_EFFORT_LINE, 'claude-desktop', CODEX_OFFER), review, 'a headless codex exec line');
  assert.strictEqual(rewriteHarness(CODEX_LINE, 'claude-desktop', CODEX_OFFER), review, 'a codex exec line written with a double-quoted /gurita: prompt');
  assert.strictEqual(
    rewriteHarness('claude --print "/gurita:promote-mission-idea-to-delivery --idea <idea path> --at <scope>" --model=sonnet --add-dir ../x --effort=medium;', 'claude-desktop', CLAUDE_OFFER),
    'claude-desktop "/gurita:promote-mission-idea-to-delivery --idea <idea path> --at <scope>" --add-dir ../x; # interactive',
    'a --print line, its flags written with =, every other word kept',
  );
});

test('every shipped headless line rewrites onto Claude Desktop from Claude Code, Antigravity, and Codex alike, as its interactive form does', () => {
  const lines = [
    ...new Set(
      parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES)
        .flatMap((recipe) => recipe.variants.flatMap((variant) => variant.lines))
        .filter((line) => line.startsWith('claude ') && isHeadless(line)),
    ),
  ];
  assert.ok(lines.length >= 10, 'the shipped recipes hold headless claude lines');
  for (const line of lines) {
    const desktop = rewriteHarness(line, 'claude-desktop', CLAUDE_OFFER) as string;
    const asked = /^claude -p ("[^"]*")/.exec(line);
    assert.ok(asked, line);
    assert.strictEqual(desktop, `claude-desktop ${asked[1]}; # interactive`, line);
    assert.strictEqual(readSkill(desktop), readSkill(line), line);
    assert.strictEqual(rewriteHarness(rewriteForm(line, 'interactive') as string, 'claude-desktop', CLAUDE_OFFER), desktop, `the interactive form: ${line}`);
    for (const [harness, offer] of [['agy', AGY_OFFER], ['codex', CODEX_OFFER]] as const) {
      const other = rewriteHarness(line, harness, offer) as string;
      assert.strictEqual(rewriteHarness(other, 'claude-desktop', offer), desktop, `${harness}: ${other}`);
    }
  }
});

test('only a line whose harness can be picked, in one of its two forms, is rewritten onto Claude Desktop, and a Desktop line onto no other harness', () => {
  assert.strictEqual(
    rewriteHarness('claude "/gurita:complete-all-tasks --mission <path>" --model "opus" --effort high;', 'claude-desktop', CLAUDE_OFFER),
    undefined,
    'a line without the # interactive mark',
  );
  assert.strictEqual(
    rewriteHarness('claude -p "/gurita:complete-all-tasks" --model "opus" --effort high; # interactive', 'claude-desktop', CLAUDE_OFFER),
    undefined,
    'a marked line in the headless form',
  );
  assert.strictEqual(rewriteHarness('claude "/gurita:discuss-new-mission-idea" --model opus; # interactive', 'claude-desktop', CLAUDE_OFFER), undefined, 'a line without both flags');
  assert.strictEqual(rewriteHarness('git pull; # interactive', 'claude-desktop', CLAUDE_OFFER), undefined);
  assert.strictEqual(rewriteHarness(DESKTOP_LINE, 'claude-desktop', CLAUDE_OFFER), DESKTOP_LINE, 'a Desktop line is given back unchanged');
  for (const [harness, offer] of [['claude', CLAUDE_OFFER], ['agy', AGY_OFFER], ['codex', CODEX_OFFER]] as const) {
    assert.strictEqual(rewriteHarness(DESKTOP_LINE, harness, offer), undefined, harness);
  }
});

test("a line's prompt is its first command's /gurita: or $gurita: word as the shell reads it, and none for a line of no harness or invoking no skill", () => {
  assert.strictEqual(readPrompt(DESKTOP_LINE), '/gurita:complete-all-tasks --mission <path>');
  assert.strictEqual(
    readPrompt('claude-desktop "/gurita:discuss-open-question --mission <path> <Short Title>. \\"<note>\\""; # interactive'),
    '/gurita:discuss-open-question --mission <path> <Short Title>. "<note>"',
  );
  assert.strictEqual(readPrompt("codex '$gurita:discuss-in-mission-context --mission <path> <question>' -m gpt-5.5; # interactive"), '$gurita:discuss-in-mission-context --mission <path> <question>');
  assert.strictEqual(readPrompt('claude -p "/gurita:review-mission-requirements --mission <path>" --model "fable";'), '/gurita:review-mission-requirements --mission <path>');
  assert.strictEqual(readPrompt('claude-desktop; # interactive'), undefined);
  assert.strictEqual(readPrompt('echo "/gurita:x"'), undefined);
  assert.strictEqual(readPrompt('claude-desktop "/gurita:x"; claude "/gurita:y"'), '/gurita:x', 'only the first command is read');
});

test('a Claude Desktop line runs in a terminal with its opening word replaced by claude and every other word kept as stored', () => {
  assert.strictEqual(claudeCodeLine(DESKTOP_LINE), 'claude "/gurita:complete-all-tasks --mission <path>"; # interactive');
  assert.strictEqual(
    claudeCodeLine("  claude-desktop '/gurita:discuss-in-mission-context --mission <path> <question>' --model=fable --effort xhigh --dangerously-skip-permissions; # interactive"),
    "  claude '/gurita:discuss-in-mission-context --mission <path> <question>' --model=fable --effort xhigh --dangerously-skip-permissions; # interactive",
    'flags, quoting, and leading space kept as stored',
  );
  assert.strictEqual(claudeCodeLine('"claude-desktop" "/gurita:x"; # interactive'), 'claude "/gurita:x"; # interactive', 'the opening word as written is replaced');
  const fallback = claudeCodeLine('claude-desktop "/gurita:x --mission <path>" --model opus --effort high; # interactive') as string;
  assert.deepStrictEqual(readLine(fallback), { harness: 'claude', model: 'opus', effort: 'high' });
  assert.strictEqual(readPrompt(fallback), '/gurita:x --mission <path>');
  for (const line of ['claude "/gurita:x"; # interactive', 'claude-desktops "/gurita:x"; # interactive', 'echo claude-desktop', '']) {
    assert.strictEqual(claudeCodeLine(line), undefined, line);
  }
});

test('a headless line is rewritten to its interactive form and back on each CLI, the # interactive mark added and dropped', () => {
  const headless = shippedRecipe('Review requirements').variants[0].lines[0];
  const interactive = 'claude "/gurita:specify-mission-starting-state --mission <path>" --dangerously-skip-permissions --model "fable" --effort xhigh; # interactive';
  assert.strictEqual(readForm(headless), 'headless');
  assert.strictEqual(rewriteForm(headless, 'interactive'), interactive);
  assert.strictEqual(readForm(interactive), 'interactive');
  assert.strictEqual(rewriteForm(interactive, 'headless'), headless);
  assert.strictEqual(
    rewriteForm(AGY_LINE, 'interactive'),
    'agy -i "/gurita:review-mission-requirements --mission <path>" --dangerously-skip-permissions --model "gemini-4-argon" --effort medium; # interactive',
    "an agy line's -p becomes -i in its place",
  );
  assert.strictEqual(rewriteForm(AGY_INTERACTIVE_LINE, 'headless'), AGY_INTERACTIVE_LINE.replace('agy -i', 'agy -p').replace(' # interactive', ''));
  assert.strictEqual(
    rewriteForm(CODEX_EFFORT_LINE, 'interactive'),
    "codex '$gurita:review-mission-requirements --mission <path>' --dangerously-bypass-approvals-and-sandbox -m gpt-5.5 -c model_reasoning_effort=high; # interactive",
    'a codex exec line loses its exec',
  );
  assert.strictEqual(
    rewriteForm(CODEX_INTERACTIVE_LINE, 'headless'),
    "codex exec '$gurita:complete-all-tasks --mission <path>' --dangerously-bypass-approvals-and-sandbox -m \"gpt-5.5\" -c model_reasoning_effort=high;",
    'a bare codex line gains exec',
  );
  assert.strictEqual(
    rewriteForm(CODEX_LINE, 'interactive'),
    "codex '$gurita:review-mission-requirements --mission <path>' -m gpt-5.5; # interactive",
    'a codex exec line invoking /gurita: is invoked as $gurita: in the bare form',
  );
});

test('a line already in the asked form is given back unchanged, and the other words and their spelling are kept', () => {
  assert.strictEqual(rewriteForm(CLAUDE_LINE, 'headless'), CLAUDE_LINE);
  assert.strictEqual(rewriteForm(AGY_INTERACTIVE_LINE, 'interactive'), AGY_INTERACTIVE_LINE);
  assert.strictEqual(rewriteForm(CODEX_EFFORT_LINE, 'headless'), CODEX_EFFORT_LINE);
  assert.strictEqual(
    rewriteForm("claude --print '/x' --model=fable --effort=high", 'interactive'),
    "claude '/x' --model=fable --effort=high # interactive",
    '--print is dropped and the =-forms kept',
  );
  assert.strictEqual(rewriteForm("claude '/x' --model=fable --effort=high   #interactive  ", 'headless'), "claude -p '/x' --model=fable --effort=high");
  assert.strictEqual(
    rewriteForm('agy "/gurita:x" --model m --effort high; # interactive', 'headless'),
    'agy -p "/gurita:x" --model m --effort high;',
    'an interactive agy line without -i gains -p after agy',
  );
});

test('every shipped line whose harness can be picked is rewritten to its other form and back on Claude Code, Antigravity, and Codex', () => {
  const lines = [
    ...new Set(
      parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES).flatMap((recipe) => recipe.variants.flatMap((variant) => variant.lines)),
    ),
  ];
  const offers = { claude: CLAUDE_OFFER, agy: AGY_OFFER, codex: CODEX_OFFER } as const;
  const counts = { claude: 0, agy: 0, codex: 0, headless: 0, interactive: 0 };
  for (const shipped of lines) {
    if (harnessChoices(shipped) === undefined) {
      continue;
    }
    for (const harness of ['claude', 'agy', 'codex'] as const) {
      const line = rewriteHarness(shipped, harness, offers[harness]) as string;
      assert.ok(line !== undefined, `${harness}: ${shipped}`);
      const form = readForm(line);
      assert.ok(form !== undefined, line);
      assert.strictEqual(form === 'headless', isHeadless(line), line);
      const otherForm = form === 'headless' ? 'interactive' : 'headless';
      const other = rewriteForm(line, otherForm);
      assert.ok(other !== undefined, line);
      assert.strictEqual(readForm(other), otherForm, other);
      assert.strictEqual(isHeadless(other), otherForm === 'headless', other);
      assert.strictEqual(other.endsWith(' # interactive'), otherForm === 'interactive', other);
      assert.deepStrictEqual(readLine(other), readLine(line), 'the harness, model, and effort are kept');
      assert.strictEqual(readPrompt(other), readPrompt(line), 'the prompt is kept');
      assert.strictEqual(readSkill(other), readSkill(line));
      const bypass = harness === 'codex' ? '--dangerously-bypass-approvals-and-sandbox' : '--dangerously-skip-permissions';
      assert.strictEqual(other.includes(bypass), line.includes(bypass), 'the bypass flag is kept');
      assert.deepStrictEqual(harnessChoices(other), ['claude', 'agy', 'codex'], 'the rewritten line keeps its harness choices');
      assert.strictEqual(rewriteForm(other, form), line, 'the way back gives the line as written');
      counts[harness]++;
      counts[form]++;
    }
  }
  assert.ok(counts.claude >= 17 && counts.agy === counts.claude && counts.codex === counts.claude, JSON.stringify(counts));
  assert.ok(counts.headless >= 30 && counts.interactive >= 15, JSON.stringify(counts));
  assert.strictEqual(
    rewriteForm(CLAUDE_INTERACTIVE_LINE, 'headless'),
    'claude -p "/gurita:complete-all-tasks --mission <path>" --dangerously-skip-permissions --model "opus" --effort high;',
  );
  assert.strictEqual(
    rewriteForm(CODEX_TASK_LINE, 'interactive'),
    "codex '$gurita:complete-task --mission <path> <Task Title>' --dangerously-bypass-approvals-and-sandbox -m \"gpt-6-luna\" -c model_reasoning_effort=high; # interactive",
  );
});

test('a line whose harness cannot be picked, or in neither form, is refused a form rewrite', () => {
  const recipes = parseShippedRecipes(fs.readFileSync(SHIPPED_RECIPES, 'utf8'), SHIPPED_RECIPES);
  const refused = recipes.flatMap((recipe) => recipe.variants.flatMap((variant) => variant.lines)).filter((line) => harnessChoices(line) === undefined);
  for (const line of [
    ...refused,
    DESKTOP_LINE,
    'git pull --model x --effort y;',
    'claude -p "/gurita:finish-mission" --model opus;',
    'claude "/gurita:discuss-new-mission-idea" --model opus; # interactive',
    "codex exec '$gurita:finish-mission' -c model_reasoning_effort=high;",
    'codex "/gurita:finish-mission" -m gpt-5.5;',
    'claude "/gurita:complete-all-tasks --mission <path>" --model "opus" --effort high;',
    'claude -p "/gurita:complete-all-tasks" --model "opus" --effort high; # interactive',
  ]) {
    assert.strictEqual(readForm(line), undefined, line);
    assert.strictEqual(rewriteForm(line, 'interactive'), undefined, line);
    assert.strictEqual(rewriteForm(line, 'headless'), undefined, line);
  }
  assert.strictEqual(rewriteForm('codex exec "echo hi" -m gpt-5.5;', 'interactive'), undefined, 'a codex exec line invoking no skill has no bare form');
});

/** The three values each CLI harness composes a line under in the composition tests, from its shipped lists. */
const RUN_VALUES: Readonly<Record<CliLineHarness, RunValues>> = {
  claude: { harness: 'claude', model: 'opus', effort: 'xhigh' },
  agy: { harness: 'agy', model: 'claude-opus-5-5', effort: 'high' },
  codex: { harness: 'codex', model: 'gpt-6-luna', effort: 'high' },
};

/** A prompt of a run the extension owns: plain text, invoking no skill. */
const RUN_PROMPT = 'Assign each remaining task a harness, a model, and an effort.';

const FORMS: readonly LineForm[] = ['headless', 'interactive'];

test('a line is composed from a harness, a model, and an effort alone in both forms on each CLI, and readLine reads the same three back', () => {
  const expected: Record<CliLineHarness, Record<LineForm, string>> = {
    claude: {
      headless: `claude -p "${RUN_PROMPT}" --dangerously-skip-permissions --model opus --effort xhigh`,
      interactive: `claude "${RUN_PROMPT}" --dangerously-skip-permissions --model opus --effort xhigh # interactive`,
    },
    agy: {
      headless: `agy -p "${RUN_PROMPT}" --dangerously-skip-permissions --model claude-opus-5-5 --effort high`,
      interactive: `agy -i "${RUN_PROMPT}" --dangerously-skip-permissions --model claude-opus-5-5 --effort high # interactive`,
    },
    codex: {
      headless: `codex exec '${RUN_PROMPT}' --dangerously-bypass-approvals-and-sandbox -m gpt-6-luna -c model_reasoning_effort=high`,
      interactive: `codex '${RUN_PROMPT}' --dangerously-bypass-approvals-and-sandbox -m gpt-6-luna -c model_reasoning_effort=high # interactive`,
    },
  };
  for (const harness of ['claude', 'agy', 'codex'] as const) {
    for (const form of FORMS) {
      const line = composeLine(RUN_VALUES[harness], form, RUN_PROMPT);
      assert.strictEqual(line, expected[harness][form], `${harness} ${form}`);
      assert.deepStrictEqual(readLine(line), RUN_VALUES[harness], `${harness} ${form} reads back its three values`);
      assert.strictEqual(/(?:^|\s)#\s*interactive\s*$/.test(line), form === 'interactive', `${harness} ${form} carries the mark with its form`);
      assert.doesNotMatch(line, /--output-format|--json|stream-json/, 'no structured-print flag is written');
    }
  }
});

test('a composed line writes the remaining flags after its effort, the three values still read back, and a value needing quotes is quoted', () => {
  for (const harness of ['claude', 'agy', 'codex'] as const) {
    for (const form of FORMS) {
      const line = composeLine(RUN_VALUES[harness], form, RUN_PROMPT, ['--add-dir', '/tmp/a dir']);
      const effort = harness === 'codex' ? '-c model_reasoning_effort=high' : `--effort ${RUN_VALUES[harness].effort}`;
      assert.ok(line.includes(`${effort} --add-dir "/tmp/a dir"`), line);
      assert.strictEqual(line.endsWith(form === 'interactive' ? '"/tmp/a dir" # interactive' : '"/tmp/a dir"'), true, line);
      assert.deepStrictEqual(readLine(line), RUN_VALUES[harness], line);
    }
  }
  const odd: RunValues = { harness: 'claude', model: 'my model', effort: 'very high' };
  const line = composeLine(odd, 'headless', RUN_PROMPT);
  assert.strictEqual(line, `claude -p "${RUN_PROMPT}" --dangerously-skip-permissions --model "my model" --effort "very high"`);
  assert.deepStrictEqual(readLine(line), odd);
  const codex: RunValues = { harness: 'codex', model: 'gpt 6', effort: 'x y' };
  assert.deepStrictEqual(readLine(composeLine(codex, 'interactive', RUN_PROMPT)), codex);
});

test('a composed line hands the CLI exactly its words, the prompt written as given as one word whatever it holds', () => {
  const prompts = [
    RUN_PROMPT,
    'Say "$HOME" and `date` here; a | b & c # not a comment * ?\non a second line, ending in a \\',
    "It's \"quoted\", $HOME, `date`, a back\\slash, # and ; | & * ? on\ntwo lines",
    '/gurita:complete-task --mission <path> <Task Title>',
  ];
  for (const harness of ['claude', 'agy', 'codex'] as const) {
    for (const form of FORMS) {
      for (const prompt of prompts) {
        const line = composeLine(RUN_VALUES[harness], form, prompt, ['--add-dir', '/tmp/a dir']);
        const script = `args() { printf '%s\\037' "$@"; }; claude() { args claude "$@"; }; agy() { args agy "$@"; }; codex() { args codex "$@"; }; ${line}`;
        const argv = execFileSync('/bin/sh', ['-c', script], { encoding: 'utf8' }).split('\x1f').slice(0, -1);
        const opening = { claude: { headless: ['claude', '-p'], interactive: ['claude'] }, agy: { headless: ['agy', '-p'], interactive: ['agy', '-i'] }, codex: { headless: ['codex', 'exec'], interactive: ['codex'] } }[harness][form];
        const values = RUN_VALUES[harness];
        const valueWords =
          harness === 'codex'
            ? ['--dangerously-bypass-approvals-and-sandbox', '-m', values.model, '-c', `model_reasoning_effort=${values.effort}`]
            : ['--dangerously-skip-permissions', '--model', values.model, '--effort', values.effort];
        assert.deepStrictEqual(argv, [...opening, prompt, ...valueWords, '--add-dir', '/tmp/a dir'], `${harness} ${form}: ${line}`);
        assert.deepStrictEqual(readLine(line), values, line);
      }
    }
  }
  assert.ok(composeLine(RUN_VALUES.codex, 'headless', 'no single quote').startsWith("codex exec 'no single quote' "), 'a Codex prompt is single-quoted');
  assert.ok(composeLine(RUN_VALUES.codex, 'headless', "it's").startsWith('codex exec "it\'s" '), 'double-quoted where it holds a single quote');
});

test('a composed line whose prompt invokes a skill reads back its form, prompt, and skill, the task line taking the shape the task run gives it', () => {
  const prompts: Record<CliLineHarness, string> = {
    claude: '/gurita:complete-task --mission <path> <Task Title>',
    agy: '/gurita:complete-task --mission <path> <Task Title>',
    codex: '$gurita:complete-task --mission <path> <Task Title>',
  };
  for (const harness of ['claude', 'agy', 'codex'] as const) {
    for (const form of FORMS) {
      const line = composeLine(RUN_VALUES[harness], form, prompts[harness]);
      assert.strictEqual(readForm(line), form, line);
      assert.strictEqual(readPrompt(line), prompts[harness], line);
      assert.strictEqual(readSkill(line), 'complete-task', line);
      assert.strictEqual(isHeadless(line), form === 'headless', line);
      assert.deepStrictEqual(harnessChoices(line), ['claude', 'agy', 'codex'], line);
    }
  }
  assert.strictEqual(
    composeLine({ harness: 'claude', model: 'opus', effort: 'high' }, 'headless', prompts.claude),
    'claude -p "/gurita:complete-task --mission <path> <Task Title>" --dangerously-skip-permissions --model opus --effort high',
  );
  assert.strictEqual(
    composeLine(RUN_VALUES.codex, 'headless', prompts.codex),
    "codex exec '$gurita:complete-task --mission <path> <Task Title>' --dangerously-bypass-approvals-and-sandbox -m gpt-6-luna -c model_reasoning_effort=high",
  );
  assert.strictEqual(
    composeLine(RUN_VALUES.claude, 'headless', '/gurita:x', []).includes('$gurita:'),
    false,
    'the prompt is written as given, its skill invocation never rewritten',
  );
});

test('a line is composed on none but the three CLIs, and never with an empty prompt, model, or effort', () => {
  const desktop = { harness: 'claude-desktop', model: 'opus', effort: 'high' } as unknown as RunValues;
  assert.throws(() => composeLine(desktop, 'interactive', RUN_PROMPT), /Claude Code, Antigravity, or Codex alone, not on claude-desktop/);
  const other = { harness: 'gemini', model: 'opus', effort: 'high' } as unknown as RunValues;
  assert.throws(() => composeLine(other, 'headless', RUN_PROMPT), /not on gemini/);
  assert.throws(() => composeLine(RUN_VALUES.claude, 'headless', ''), /empty prompt/);
  assert.throws(() => composeLine({ ...RUN_VALUES.agy, model: '' }, 'headless', RUN_PROMPT), /empty model/);
  assert.throws(() => composeLine({ ...RUN_VALUES.codex, effort: '' }, 'interactive', RUN_PROMPT), /empty effort/);
  assert.throws(() => composeLine(RUN_VALUES.claude, 'both' as LineForm, RUN_PROMPT), /headless or interactive, not both/);
});
