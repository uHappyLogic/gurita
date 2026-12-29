import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { act, ALPHA, ANSWER, ASKED, begin, BETA, calm, canvas, cause, CHOOSE, context, define, DERIVE, endRun, errors, EXECUTE, FINISH, git, GUIDELINE, IDEAS, NIGHTLY, notices, option, pane, PREPARE, QUESTIONS, RECIPES, removeAt, REVIEW, REVIEW_IDEA, root, row, states, stored, taskList, terminals, until, withGate, withQuestions } from './queueEngineProject';

// The queue's engine over the project of `queueEngineProject.ts`: task work kept back by the scope
// gate.

test("task work whose scope another started mission holds stays waiting, its cause naming the holder, and starts by itself once the holder's finish landed", async () => {
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList('Build It'));
  fs.writeFileSync(RECIPES, `${NIGHTLY}\n### Add one\n\n#### only\n\`\`\`\nclaude -p "/gurita:submit-task --mission <path> Tidy up" --model "opus" --effort high;\n\`\`\`\n`);
  await withGate(async (gate) => {
    for (const [at, [recipe, variant]] of [DERIVE, PREPARE, EXECUTE, ['Add one', 'only'] as const].entries()) {
      const holder = `mission_holder-${at}/`;
      await define(holder);
      fs.writeFileSync(path.join(root, holder, 'requirements.md'), `# The holder ${at}\n\n## Goal\n\nA goal.\n`);
      git('commit', '-q', '-a', '-m', 'Name it');
      gate(`${holder}\n`);
      pane.refreshMissions(context);
      await calm();
      // The holder's own Finish mission is queued nowhere.
      await begin(row(ALPHA, act('a1', recipe, variant), act('a2', ...FINISH)), row(BETA, act('b1', ...FINISH, { waitsFor: 'a1' })), row(IDEAS[0], act('i1', ...REVIEW_IDEA)));
      const heldBy = `Its scope is held by The holder ${at}`;
      await until(() => cause('a1') === heldBy, `the holder ${recipe} waits for is named`);
      await until(() => states().i1 === 'running', 'a row that does not depend on it goes on');
      pane.refreshMissions(context);
      await calm();
      assert.deepStrictEqual(states(), { a1: 'waiting', a2: 'waiting', b1: 'waiting', i1: 'running' }, 'it holds its place for as long as the hold lasts');
      assert.deepStrictEqual([terminals.length, errors, notices], [1, [], []]);

      gate(undefined);
      removeAt(holder, `Mission-finish: ${holder}\n\nThe holder\n\n- It was built.`);
      pane.refreshMissions(context);
      await until(() => states().a1 === 'running', `${recipe} started once the scope is free`);
      await until(() => cause('a1') === undefined, 'and is held for nothing');
    }
  });
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList());
  fs.writeFileSync(RECIPES, NIGHTLY);
});

test('reviews, picks, answers, Auto-assign, and Finish mission start under a held scope', async () => {
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList('Build It'));
  fs.writeFileSync(GUIDELINE, 'Give it to anyone.\n');
  await withGate(async (gate) => {
    gate(`${BETA}\n`);
    await withQuestions(QUESTIONS, async () => {
      const free = [
        act('a1', ...REVIEW),
        act('a2', 'Approve picks and review again', 'answer, review, alternatives, picks'),
        act('a3', ...ANSWER, { values: { 'Short Title': 'Which cache', 'answer text': 'On disk.' } }),
        act('a4', ...CHOOSE, { values: { 'Short Title': 'Which cache', 'Alternative Id': 'A2' } }),
        act('a5', ...FINISH),
        act('a6', '', '', { run: { kind: 'autoAssign' } }),
      ];
      await begin(row(ALPHA, ...free));
      for (const { id } of free) {
        await until(() => states()[id] === 'running', `${id} started`);
        endRun(ALPHA);
      }
    });
  });
  fs.rmSync(GUIDELINE);
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList());
});

test('task work whose scope gate cannot be checked stays waiting with the cause, and starts once the gate reads free', async () => {
  await withGate(async (gate) => {
    gate('Error: the repository is a shallow clone');
    await begin(row(ALPHA, act('a1', ...DERIVE)));
    await until(() => cause('a1') === 'Whether its scope is held could not be checked: Error: the repository is a shallow clone', 'the cause is shown');
    assert.deepStrictEqual([states(), terminals.length], [{ a1: 'waiting' }, 0]);
    gate(undefined);
    pane.refreshMissions(context);
    await until(() => states().a1 === 'running', 'it starts');
  });
});

test('the gate is read once ahead of the whole action, so a scope held since keeps back none of the runs that follow its chain', async () => {
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList('Build It'));
  await withGate(async (gate) => {
    await begin(row(ALPHA, act('a1', ...PREPARE), act('a2', ...EXECUTE)));
    await until(() => terminals.length === 1, 'the chain started');
    gate(`${BETA}\n`);
    fs.writeFileSync(option(terminals[0], '--finished-file'), '');
    endRun(ALPHA);
    await until(() => terminals.length === 2, 'the task run followed');
    assert.deepStrictEqual([terminals[1].args[1], states()], ['loop', { a1: 'running', a2: 'waiting' }]);
    endRun(ALPHA);
    await until(() => cause('a2') === `Its scope is held by ${BETA}`, 'the next action reads it afresh');
    assert.deepStrictEqual([terminals.length, states()], [2, { a1: 'done', a2: 'waiting' }]);
  });
  fs.writeFileSync(path.join(root, ALPHA, 'TASKS_TODO.md'), taskList());
});

test('an action changed while its gate is read starts as it is by then, and one removed meanwhile does not start', async () => {
  await withGate(async (gate) => {
    for (const actions of [[act('a1', ...PREPARE)], []]) {
      await begin();
      gate('ask');
      await begin(row(ALPHA, act('a1', ...DERIVE)));
      await until(() => fs.existsSync(ASKED), 'the gate is being read');
      stored.set(canvas.CANVAS_QUEUE_KEY, { paused: false, nodes: row(ALPHA, ...actions) });
      gate(undefined);
      fs.rmSync(ASKED);
      if (actions.length > 0) {
        await until(() => states().a1 === 'running', 'it started');
      } else {
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      assert.deepStrictEqual([terminals.map(({ name }) => name), errors], [actions.map(() => `Gurita: Derive and complete tasks (${ALPHA})`), []]);
    }
  });
});
