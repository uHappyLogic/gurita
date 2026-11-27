import { test } from 'node:test';
import * as assert from 'node:assert';
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { HandedHarness } from '../assignPrompt';
import { briefHash } from '../assignmentStores';
import {
  AutoAssignOutcome,
  NO_RESULT_FILE,
  RESULT_FILE_NAME,
  autoAssignArguments,
  autoAssignLine,
  autoAssignResults,
  noResultOutcome,
  readAutoAssignResult,
  resultSignal,
} from '../autoAssign';
import { readLine } from '../lineValues';

// Auto-assign's run as the extension builds and reads it: the headless line composed from the
// Auto-assign run's three values, the runner's `assign` arguments a click hands, the result file
// the extension names, and the read of that file into what was taken and left, checked against the
// file the real runner writes for a canned print.

const EXTENSION_ROOT = path.join(__dirname, '..', '..');

const TITLES = ['Add The Parser', 'Write The Docs', 'Port The Runner'];

const HARNESSES: HandedHarness[] = [
  { harness: 'claude', models: ['fable', 'opus'], efforts: ['xhigh', 'high'] },
  { harness: 'codex', models: ['gpt-6-luna'], efforts: ['high'] },
];

const BRIEFS = new Map([
  ['Add The Parser', 'Parse the input.'],
  ['Write The Docs', 'Document it.'],
  ['Port The Runner', 'Port it.'],
]);

/** One entry of the assigning line's print, as the prompt has the run print it. */
function entry(title: string, harness: string, model: string, effort: string): string {
  return `Task assignment: ${JSON.stringify({ title, harness, model, effort })}`;
}

test("the assigning run's line is composed headless from the run's three values alone, on each CLI harness, around the filled prompt as one word", () => {
  const prompt = 'Assign "these" tasks: $HOME `x`';
  const claude = autoAssignLine({ harness: 'claude', model: 'opus', effort: 'high' }, prompt);
  assert.ok(claude.startsWith('claude -p "'), claude);
  assert.ok(claude.endsWith('--dangerously-skip-permissions --model opus --effort high'), claude);
  assert.ok(!claude.includes('# interactive'), 'the headless form, whose print the runner reads');
  assert.deepStrictEqual(readLine(claude), { harness: 'claude', model: 'opus', effort: 'high' });
  const agy = autoAssignLine({ harness: 'antigravity', model: 'claude-opus-5-5', effort: 'high' }, prompt);
  assert.ok(agy.startsWith('agy -p "'), agy);
  assert.deepStrictEqual(readLine(agy), { harness: 'agy', model: 'claude-opus-5-5', effort: 'high' });
  const codex = autoAssignLine({ harness: 'codex', model: 'gpt-6-luna', effort: 'high' }, prompt);
  assert.ok(codex.startsWith("codex exec '"), codex);
  assert.ok(codex.endsWith('--dangerously-bypass-approvals-and-sandbox -m gpt-6-luna -c model_reasoning_effort=high'), codex);
  for (const line of [claude, agy, codex]) {
    assert.ok(!/--output-format|--json/.test(line), 'no structured-print flag');
  }
  // Run under /bin/sh with a stand-in CLI, the line hands the prompt whole as one word.
  const handed = spawnSync('/bin/sh', ['-c', `claude() { printf '%s\\n' "$2"; }; ${claude}`], { encoding: 'utf8' });
  assert.strictEqual(handed.stdout, `${prompt}\n`);
  assert.throws(() => autoAssignLine({ harness: 'claude-desktop' as never, model: 'opus', effort: 'high' }, prompt), /Claude Code, Antigravity, or Codex/);
});

test("the runner's assign arguments hand the line, every remaining title in order, each enabled harness with its whole lists, and the result file, each value one argument", () => {
  assert.deepStrictEqual(autoAssignArguments('claude -p "x"', TITLES, HARNESSES, '/tmp/result.json'), [
    'assign',
    '--line', 'claude -p "x"',
    '--title', 'Add The Parser',
    '--title', 'Write The Docs',
    '--title', 'Port The Runner',
    '--harness', 'claude',
    '--harness', 'codex',
    '--model', 'claude', 'fable',
    '--model', 'claude', 'opus',
    '--model', 'codex', 'gpt-6-luna',
    '--effort', 'claude', 'xhigh',
    '--effort', 'claude', 'high',
    '--effort', 'codex', 'high',
    '--result-file', '/tmp/result.json',
  ]); // prettier-ignore
});

test('the result file stands in a directory of its own under the system temporary directory, outside any project, and goes with it', () => {
  const signal = resultSignal();
  try {
    assert.strictEqual(path.basename(signal.file), RESULT_FILE_NAME);
    assert.ok(path.dirname(signal.file).startsWith(fs.realpathSync(os.tmpdir())) || path.dirname(signal.file).startsWith(os.tmpdir()));
    assert.strictEqual(signal.stands(), false, 'not yet written');
    fs.writeFileSync(signal.file, '{}');
    assert.strictEqual(signal.stands(), true);
    assert.strictEqual(signal.read(), '{}');
  } finally {
    signal.remove();
  }
  assert.strictEqual(fs.existsSync(path.dirname(signal.file)), false, 'its directory is removed');
});

/**
 * The result file the real runner writes for `print`, the canned print of a stubbed session, handed
 * the arguments `autoAssignArguments` builds; with its exit status.
 */
function runnerResult(print: string, lineStatus = '0'): { text: string; status: number | null } {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-assign-test-'));
  try {
    const file = path.join(directory, RESULT_FILE_NAME);
    const script = [
      'import sys',
      'sys.path.insert(0, sys.argv[1])',
      'import runner',
      'runner.run_assign_session = lambda line, run_dir: runner.AssignPrint(0, sys.argv[3], sys.argv[2])',
      'sys.exit(runner.main(sys.argv[4:]))',
    ].join('\n');
    const args = autoAssignArguments('claude -p "Assign the tasks."', TITLES, HARNESSES, file);
    const run = spawnSync('python3', ['-c', script, EXTENSION_ROOT, print, lineStatus, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    assert.strictEqual(run.stderr, '', 'the runner refuses none of the arguments');
    return { text: fs.readFileSync(file, 'utf8'), status: run.status };
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

test('a result file the runner wrote with every task taken is read in full, each with the values its entry named, and nothing left', () => {
  const print = [
    'Some words first.',
    entry('Add The Parser', 'claude', 'opus', 'xhigh'),
    entry('Write The Docs', 'codex', 'gpt-6-luna', 'high'),
    entry('Port The Runner', 'claude', 'fable', 'high'),
  ].join('\n');
  const { text, status } = runnerResult(print);
  assert.strictEqual(status, 0);
  const outcome = readAutoAssignResult(text, TITLES, HARNESSES);
  assert.deepStrictEqual(outcome, {
    taken: [
      { title: 'Add The Parser', harness: 'claude', model: 'opus', effort: 'xhigh' },
      { title: 'Write The Docs', harness: 'codex', model: 'gpt-6-luna', effort: 'high' },
      { title: 'Port The Runner', harness: 'claude', model: 'fable', effort: 'high' },
    ],
    left: [],
    total: 3,
  });
  assert.deepStrictEqual(autoAssignResults(outcome, BRIEFS), [
    { title: 'Add The Parser', result: { harness: 'claude', model: 'opus', effort: 'xhigh', briefHash: briefHash('Parse the input.') } },
    { title: 'Write The Docs', result: { harness: 'codex', model: 'gpt-6-luna', effort: 'high', briefHash: briefHash('Document it.') } },
    { title: 'Port The Runner', result: { harness: 'claude', model: 'fable', effort: 'high', briefHash: briefHash('Port it.') } },
  ], 'each taken task is kept hashed against the brief the run was handed');
});

test('a result file the runner wrote with some tasks left is read in part: each task taken, and each left with its reason, in the list order', () => {
  const print = [
    entry('Port The Runner', 'codex', 'gpt-6-luna', 'high'),
    entry('Write The Docs', 'antigravity', 'claude-opus-5-5', 'high'),
    entry('Not A Task', 'claude', 'opus', 'high'),
  ].join('\n');
  const { text, status } = runnerResult(print);
  assert.strictEqual(status, 1, 'a run that left a task does not close by itself');
  const outcome = readAutoAssignResult(text, TITLES, HARNESSES);
  assert.deepStrictEqual(outcome.taken, [{ title: 'Port The Runner', harness: 'codex', model: 'gpt-6-luna', effort: 'high' }]);
  assert.deepStrictEqual(outcome.left, [
    { title: 'Add The Parser', reason: 'the print holds no entry for it' },
    { title: 'Write The Docs', reason: 'its entry names the harness "antigravity", not one of the enabled harnesses (claude, codex)' },
  ]);
  assert.strictEqual(outcome.total, 3);
  assert.strictEqual(outcome.failure, undefined);
  assert.deepStrictEqual(autoAssignResults(outcome, BRIEFS).map((each) => each.title), ['Port The Runner'], 'a left task gets no kept result');
});

test('a result file the runner wrote taking nothing is read as nothing taken, every task left: a failed line with why, and a print with no readable entry', () => {
  const failed = runnerResult(entry('Add The Parser', 'claude', 'opus', 'xhigh'), '3');
  const outcome = readAutoAssignResult(failed.text, TITLES, HARNESSES);
  assert.deepStrictEqual(outcome, {
    taken: [],
    left: TITLES.map((title) => ({ title, reason: 'the assigning line exited with status 3' })),
    total: 3,
    failure: 'the assigning line exited with status 3',
  });
  assert.deepStrictEqual(autoAssignResults(outcome, BRIEFS), []);
  const empty = readAutoAssignResult(runnerResult('No entries at all.').text, TITLES, HARNESSES);
  assert.deepStrictEqual(empty, { taken: [], left: TITLES.map((title) => ({ title, reason: 'the print holds no readable entry' })), total: 3 });
});

test('a result file not in the form the runner writes for the handed values is taken as a whole as nothing taken, every task left with the cause', () => {
  const good = JSON.parse(runnerResult(entry('Add The Parser', 'claude', 'opus', 'xhigh')).text) as Record<string, unknown>;
  const cases: [string, unknown, RegExp][] = [
    ['not JSON', 'not json', /^its result file could not be read: /],
    ['no object', [], /not in form: it holds no JSON object$/],
    ['no taken list', { ...good, taken: 'x' }, /taken, left, or refused is not a list/],
    ['a bad line_failure', { ...good, line_failure: 7 }, /line_failure is neither null nor a reason/],
    ['an unhanded title', { ...good, taken: [{ title: 'Other', harness: 'claude', model: 'opus', effort: 'xhigh' }] }, /names "Other", not one of the remaining tasks/],
    ['an unhanded model', { ...good, taken: [{ title: 'Add The Parser', harness: 'claude', model: 'sonnet', effort: 'xhigh' }] }, /names values the run was not handed/],
    ['an unhanded harness', { ...good, taken: [{ title: 'Add The Parser', harness: 'claude-desktop', model: 'opus', effort: 'xhigh' }] }, /names values the run was not handed/],
    ['a field too many', { ...good, taken: [{ title: 'Add The Parser', harness: 'claude', model: 'opus', effort: 'xhigh', note: 'x' }] }, /exactly title, harness, model, and effort/],
    ['a title twice', { ...good, left: [...(good.left as unknown[]), { title: 'Add The Parser', reason: 'again' }] }, /names "Add The Parser" more than once/],
    ['a title missing', { ...good, left: (good.left as unknown[]).slice(1) }, /names nothing for "Write The Docs"/],
    ['a failed line taking a task', { ...good, line_failure: 'it failed' }, /its line failed, yet it takes a task/],
  ];
  for (const [label, document, cause] of cases) {
    const outcome = readAutoAssignResult(typeof document === 'string' ? document : JSON.stringify(document), TITLES, HARNESSES);
    assert.deepStrictEqual(outcome.taken, [], `${label}: nothing taken`);
    assert.match(outcome.failure ?? '', cause, label);
    assert.deepStrictEqual(outcome.left.map((each) => each.title), TITLES, `${label}: every task left`);
    assert.ok(outcome.left.every((each) => each.reason === outcome.failure), `${label}: with the cause`);
  }
});

test('a run whose terminal closed with no result file standing took nothing, every task left as it was', () => {
  const outcome: AutoAssignOutcome = noResultOutcome(TITLES, NO_RESULT_FILE);
  assert.deepStrictEqual(outcome, { taken: [], left: TITLES.map((title) => ({ title, reason: NO_RESULT_FILE })), total: 3, failure: NO_RESULT_FILE });
  assert.deepStrictEqual(autoAssignResults(outcome, BRIEFS), []);
});
