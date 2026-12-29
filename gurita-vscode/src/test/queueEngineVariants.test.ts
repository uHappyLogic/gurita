import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import { act, ALPHA, begin, BETA, calm, cause, choose, context, deleteVariant, endRun, errors, FINISH, IDEAS, linesOf, NIGHTLY, nodeOf, notices, pane, pickDefault, posts, queue, readRecipes, receivers, RECIPES, replaceLineValue, REVIEW, REVIEW_IDEA, row, runOf, setHarnessEnabled, SHIPPED, states, STORE, terminals, until } from './queueEngineProject';

// The queue's engine over the project of `queueEngineProject.ts`: which variant of its recipe an
// action starts in, and what happens where none can be queued.

test("the kept variant's lines are read as the action starts, and one deleted or renamed gives way to the recipe's default", async () => {
  const base = () => readRecipes(SHIPPED, undefined, undefined, RECIPES);
  const second = { name: 'second', origin: 'project' as const };
  await begin(row(ALPHA, act('a1', ...REVIEW), act('a2', 'Nightly', 'second'), act('a3', 'Nightly', 'second')));
  await until(() => terminals.length === 1, 'the row started');
  replaceLineValue(STORE, base(), 'Nightly', second, 0, 'model', 'haiku');
  endRun(ALPHA);
  await until(() => terminals.length === 2, 'the edited variant started');
  assert.match(linesOf(terminals[1])[0], /--model "haiku" --effort low/);
  deleteVariant(STORE, base(), 'Nightly', second);
  endRun(ALPHA);
  await until(() => terminals.length === 3, 'the default started');
  assert.match(linesOf(terminals[2])[0], /--model "opus" --effort high/);
  fs.rmSync(STORE);
});

/** A recipe `Weekly` of the variants `variants`, each a name with the one line it holds. */
const weekly = (...variants: [string, string][]): string => `${NIGHTLY}\n### Weekly\n${variants.map(([name, line]) => `\n#### ${name}\n\`\`\`\n${line}\n\`\`\`\n`).join('')}`;

const headless = (model: string): string => `claude -p "/gurita:finish-mission --mission <path>" --model "${model}" --effort high;`;

const TALK = 'claude "/gurita:finish-mission --mission <path>" --model "opus" --effort high; # interactive';

const DESK = 'claude-desktop "/gurita:finish-mission --mission <path>"; # interactive';

const CODEX = "codex exec '$gurita:finish-mission --mission <path>' -m gpt-5.5 -c model_reasoning_effort=high;";

/** Runs `check` with `text` as the project's recipe file and `disabled` as the harnesses the Settings window disabled, both taken back after it. */
async function withRecipes(text: string, disabled: ('claude' | 'codex')[], check: () => Promise<void>): Promise<void> {
  fs.writeFileSync(RECIPES, text);
  disabled.forEach((each) => setHarnessEnabled(STORE, each, false));
  try {
    await check();
  } finally {
    // Emptied first, so that nothing starts from what is put back.
    await begin();
    fs.writeFileSync(RECIPES, NIGHTLY);
    fs.rmSync(STORE, { force: true });
  }
}

test('an action whose kept variant can no longer be queued starts in the default where that fits, else in the first that does, both being noted on its node', async () => {
  const cases: [string, string, ('claude' | 'codex')[], string, string][] = [
    ['made interactive', weekly(['plain', headless('opus')], ['kept', TALK]), [], 'plain', 'opus'],
    ['sent to Claude Desktop', weekly(['plain', headless('opus')], ['kept', DESK]), [], 'plain', 'opus'],
    ['deleted or renamed', weekly(['plain', headless('opus')], ['renamed', headless('haiku')]), [], 'plain', 'opus'],
    ['on a disabled harness', weekly(['plain', headless('opus')], ['kept', CODEX]), ['codex'], 'plain', 'opus'],
    ['with an interactive default', weekly(['talk', TALK], ['kept', DESK], ['third', headless('sonnet')], ['fourth', headless('haiku')]), [], 'third', 'sonnet'],
    ['with a default on a disabled harness', weekly(['other', CODEX], ['third', headless('sonnet')]), ['codex'], 'third', 'sonnet'],
  ];
  for (const [what, recipes, disabled, ran, model] of cases) {
    await withRecipes(recipes, disabled, async () => {
      await begin(row(ALPHA, act('a1', 'Weekly', 'kept')));
      await until(() => terminals.length === 1, `${what}: another variant started`);
      assert.match(linesOf(terminals[0])[0], new RegExp(`--model "${model}"`), what);
      const node = nodeOf('a1');
      assert.deepStrictEqual([node?.state, node?.ranIn, node?.run], ['running', ran, { kind: 'recipe', recipe: 'Weekly', variant: 'kept' }], what);
      endRun(ALPHA);
      await until(() => states().a1 === 'done', `${what}: it is done`);
      assert.strictEqual(nodeOf('a1')?.ranIn, ran, what);
      assert.deepStrictEqual(errors, [], what);
    });
  }
});

test("the default picked in the Settings window is the one an action falls back on, on an idea's action too, and one whose kept variant fits names no other", async () => {
  await withRecipes(weekly(['plain', headless('opus')], ['picked', headless('sonnet')], ['kept', TALK]), [], async () => {
    pickDefault(STORE, readRecipes(SHIPPED, undefined, undefined, RECIPES), 'Weekly', { name: 'picked', origin: 'project' });
    await begin(row(ALPHA, act('a1', 'Weekly', 'kept')), row(BETA, act('b1', 'Weekly', 'plain')), row(IDEAS[0], act('i1', 'review-mission-idea', 'gone')));
    await until(() => terminals.length === 3, 'all three started');
    assert.match(linesOf(runOf(ALPHA))[0], /--model "sonnet"/);
    assert.match(linesOf(runOf(BETA))[0], /--model "opus"/);
    assert.deepStrictEqual(queue().nodes.map((each) => each.ranIn), ['picked', undefined, REVIEW_IDEA[1]]);
  });
});

test('where no variant of the recipe can be queued the action waits in its place with the cause shown, and starts by itself once one can', async () => {
  await withRecipes(weekly(['talk', TALK], ['desk', DESK], ['kept', CODEX]), ['codex'], async () => {
    pane.openMissionWindow(context, ALPHA);
    receivers.get('gurita.mission')?.({ type: 'ready' });
    await begin(row(ALPHA, act('a1', 'Weekly', 'kept'), act('a2', ...FINISH)), row(BETA, act('b1', ...FINISH, { waitsFor: 'a1' })));
    const unfit = 'No variant of it can be queued now: talk holds an interactive line; desk ends in Claude Desktop; kept has a line on a disabled harness';
    await until(() => cause('a1') === unfit, 'the cause is shown');
    await calm();
    assert.deepStrictEqual([states(), terminals.length, errors, notices], [{ a1: 'waiting', a2: 'waiting', b1: 'waiting' }, 0, [], []]);
    assert.strictEqual(posts.get('gurita.mission')?.queued, `Next in the queue: Weekly · 1 behind it · ${unfit}`);
    setHarnessEnabled(STORE, 'codex', true);
    await pane.recipesChanged(context);
    await until(() => states().a1 === 'running', 'it started once its harness was enabled');
    assert.match(linesOf(terminals[0])[0], /^codex exec/);
    assert.strictEqual(nodeOf('a1')?.ranIn, undefined, 'the chosen variant itself ran');
  });
});

test('an action whose recipe is gone waits with that cause, and starts by itself once the recipe file holds it again, with nothing else telling of it', async () => {
  await withRecipes(NIGHTLY, [], async () => {
    await begin(row(ALPHA, act('a1', 'Weekly', 'kept')));
    await until(() => cause('a1') === 'The recipes hold no variant of Weekly any more', 'the cause is shown');
    assert.deepStrictEqual([states(), terminals.length, errors], [{ a1: 'waiting' }, 0, []]);
    fs.writeFileSync(RECIPES, weekly(['back', headless('opus')]));
    await until(() => states().a1 === 'running', 'it started once the recipe came back');
    assert.strictEqual(nodeOf('a1')?.ranIn, 'back');
  });
});

test('an action that stopped in another variant than the chosen one is run again, in the chosen one where that fits by then', async () => {
  await withRecipes(weekly(['plain', headless('opus')], ['kept', TALK]), [], async () => {
    await begin(row(ALPHA, act('a1', 'Weekly', 'kept')));
    await until(() => terminals.length === 1, 'the default started');
    endRun(ALPHA, { outcome: 'stopped', line: 1, total: 1 });
    await until(() => states().a1 === 'stopped', 'it stopped');
    assert.deepStrictEqual([nodeOf('a1')?.end, nodeOf('a1')?.ranIn], [{ line: 1, total: 1 }, 'plain']);
    choose('a1', 'runAgain');
    await until(() => terminals.length === 2, 'it is run again in the default');
    endRun(ALPHA, { outcome: 'stopped', line: 1, total: 1 });
    await until(() => states().a1 === 'stopped', 'it stopped again');
    fs.writeFileSync(RECIPES, weekly(['plain', headless('opus')], ['kept', headless('haiku')]));
    choose('a1', 'runAgain');
    await until(() => terminals.length === 3, 'it is run again in the chosen one');
    assert.match(linesOf(terminals[2])[0], /--model "haiku"/);
    assert.deepStrictEqual([nodeOf('a1')?.ranIn, errors], [undefined, []]);
  });
});
