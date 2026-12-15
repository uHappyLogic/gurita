import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { IdeaDocument, IdeaPart, parseIdeaDocument, readIdeaDocument } from '../ideaDocument';

const MARK =
  'Handed over as `lib/mission_guide/`. Every open question under this line stood open then and is left unanswered; an answer may since stand in `lib/mission_guide/requirements.md`, and none is promised.';

const WHOLE = `# Getting-started  guide

Some prose above the sections.

## Goal

Write a guide a newcomer can follow.

It ends on a first result.

## What it should be like

# Not the title

Short.

## Open questions

### Who the guide is for

Who should be able to follow the guide from start to end?
One sentence naming the reader answers it.

### Where it   is read

On which page will it stand?

Samples:

- The release page
- The reader the release page already names:

  ## Who this is for
  Samples: none
    indented further
- A third

## Decisions to be made during delivery

This idea holds what the guide is for. How it is written is its mission's.

- **Git integration** How a run commits, and under what subject
- **Page  layout** How the page is laid out,
  its headings included
`;

/** A document with a good goal, questions, and decisions, the named sections' bodies replaced. */
function sample(parts: { goal?: string; questions?: string; decisions?: string }): string {
  return [
    '# Sample',
    '## Goal',
    parts.goal ?? 'The goal.',
    '## Open questions',
    parts.questions ?? '### Good question\n\nWhat is it?',
    '## Decisions to be made during delivery',
    parts.decisions ?? 'The line.\n\n- **Good entry** Something',
  ].join('\n');
}

const GOOD = {
  goal: { state: 'read', content: 'The goal.' },
  questions: { state: 'read', content: [{ title: 'Good question', text: 'What is it?', samples: [] }] },
  decisions: { state: 'read', content: [{ identifier: 'Good entry', text: 'Something' }] },
};

function content<T>(part: IdeaPart<T>): T {
  assert.ok(part.state === 'read', part.state === 'failed' ? part.message : '');
  return part.content;
}

/** Checks that exactly the named part failed, with a message naming the file and the departure. */
function failsAlone(document: IdeaDocument, name: 'goal' | 'questions' | 'decisions', expected: RegExp): void {
  const failed = document[name];
  assert.ok(failed.state === 'failed', `${name} read, expected ${expected}`);
  assert.match(failed.message, /^idea\.md: /);
  assert.match(failed.message, expected);
  for (const other of ['goal', 'questions', 'decisions'] as const) {
    if (other !== name) {
      assert.deepStrictEqual(document[other], GOOD[other]);
    }
  }
}

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'ideaDocument.ts'), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]vscode['"]|require\(\s*['"]vscode['"]\s*\)/);
});

test('a whole document is read into its title, goal, questions, and decisions', () => {
  const expected = {
    title: 'Getting-started guide',
    goal: { state: 'read', content: 'Write a guide a newcomer can follow.\n\nIt ends on a first result.' },
    questions: {
      state: 'read',
      content: [
        {
          title: 'Who the guide is for',
          text: 'Who should be able to follow the guide from start to end?\nOne sentence naming the reader answers it.',
          samples: [],
        },
        {
          title: 'Where it is read',
          text: 'On which page will it stand?',
          samples: [
            'The release page',
            'The reader the release page already names:\n\n## Who this is for\nSamples: none\n  indented further',
            'A third',
          ],
        },
      ],
    },
    decisions: {
      state: 'read',
      content: [
        { identifier: 'Git integration', text: 'How a run commits, and under what subject' },
        { identifier: 'Page layout', text: 'How the page is laid out,\nits headings included' },
      ],
    },
  };
  assert.deepStrictEqual(parseIdeaDocument(WHOLE), expected);
  assert.deepStrictEqual(parseIdeaDocument(`\uFEFF${WHOLE.replace(/\n/g, '\r\n')}`), expected);
});

test('the sections stand in any order', () => {
  const document = parseIdeaDocument(
    '# T\n## Decisions to be made during delivery\n- **Good entry** Something\n## Open questions\n### Good question\nWhat is it?\n## Goal\nThe goal.\n',
  );
  assert.deepStrictEqual(document, { title: 'T', ...GOOD });
});

test('the title is the first top heading above every section, and none there is no departure', () => {
  const titles: [string, string | undefined][] = [
    ['# First\n# Second\n## Goal\nG', 'First'],
    ['Prose.\n\n# Below prose\n## Goal\nG', 'Below prose'],
    ['## Goal\nG\n# Late', undefined],
    ['# \n# Second\n## Goal\nG', undefined],
    ['#\n## Goal\nG', undefined],
    ['#hashtag\n## Goal\nG', undefined],
    ['', undefined],
  ];
  for (const [text, expected] of titles) {
    assert.strictEqual(parseIdeaDocument(text).title, expected, JSON.stringify(text));
  }
  assert.strictEqual(content(parseIdeaDocument('## Goal\nG').goal), 'G');
});

test('an absent or bare open questions or decisions section is an empty part', () => {
  for (const text of ['# T\n## Goal\nThe goal.', '# T\n## Goal\nThe goal.\n## Open questions\n\n## Decisions to be made during delivery\n']) {
    assert.deepStrictEqual(parseIdeaDocument(text), {
      title: 'T',
      goal: GOOD.goal,
      questions: { state: 'read', content: [] },
      decisions: { state: 'read', content: [] },
    });
  }
  assert.deepStrictEqual(content(parseIdeaDocument(sample({ decisions: 'The line alone.' })).decisions), []);
});

test('the goal fails alone when it is missing, empty, or stands twice', () => {
  const missing = sample({}).replace('## Goal\nThe goal.\n', '');
  failsAlone(parseIdeaDocument(missing), 'goal', /there is no "## Goal" section/);
  failsAlone(parseIdeaDocument(sample({ goal: ' \n' })), 'goal', /the "## Goal" section holds no text/);
  failsAlone(parseIdeaDocument(sample({ goal: 'One.\n## Goal\nTwo.' })), 'goal', /the heading "## Goal" stands 2 times/);
});

test('every departure in the open questions fails that part alone', () => {
  const cases: [string, RegExp][] = [
    ['### Same title\nA?\n### same  TITLE\nB?', /the Short Title "same TITLE" at line 7 stands twice/],
    ['A stray line.\n### Title\nA?', /line 5, under "## Open questions", belongs to no open question/],
    ['- A bullet question', /line 5, under "## Open questions", belongs to no open question/],
    ['### Title\n\n### Other\nB?', /the open question "Title" at line 5 has no text/],
    ['### Title\nSamples:\n- A', /the open question "Title" at line 5 has no text/],
    ['### Title\nA?\nSamples: one, two', /"Samples:" of the open question "Title" does not stand alone on line 7/],
    ['### Title\nA?\nSamples:\n', /"Samples:" of the open question "Title" at line 7 has no "- " bullet under it/],
    ['### Title\nA?\nSamples:\n- A\nStray', /line 9, under "Samples:" of the open question "Title", neither/],
    ['### Title\nA?\nSamples:\n- A\n one space', /line 9, under "Samples:" of the open question "Title", neither/],
    ['### Title\nA?\nSamples:\n  Indented first\n- A', /line 8, under "Samples:" of the open question "Title", neither/],
    ['### Title\nA?\nSamples:\n- A\nSamples:\n- B', /line 9, under "Samples:" of the open question "Title", neither/],
    ['### Title\nA?\nSamples:\n- A\n- \n', /the sample of the open question "Title" at line 9 is empty/],
    ['### \nA?', /the Short Title at line 5 is empty/],
    ['### A/B\nA?', /the Short Title "A\/B" at line 5 holds a \//],
    ['### A "b"\nA?', /holds a "/],
    ['### A $b\nA?', /holds a \$/],
    ['### A `b`\nA?', /holds a backtick/],
    ['### A \\b\nA?', /holds a \\/],
    ['### A\u0007b\nA?', /the Short Title at line 5 holds the control character U\+0007/],
    ['### A. B\nA?', /holds a "\." followed by whitespace/],
    ['### A.\nA?', /ends in a "\."/],
    ['### -A\nA?', /opens with a "-"/],
    ['### Title\nA?\n## Open questions\n### Other\nB?', /the heading "## Open questions" stands 2 times/],
  ];
  for (const [questions, expected] of cases) {
    failsAlone(parseIdeaDocument(sample({ questions })), 'questions', expected);
  }
});

test('every departure in the decisions fails that part alone', () => {
  const cases: [string, RegExp][] = [
    ['The line.\n- How a run commits', /the decision entry at line 10 does not open with an identifier in bold type: - How a run commits/],
    ['- **Good** One\n- Two', /the decision entry at line 10 does not open/],
    ['- **** One', /the decision entry at line 9 does not open/],
    ['- **Glued**text', /the decision entry at line 9 does not open/],
    ['- **Alone**', /the decision entry "Alone" at line 9 names no decision after its identifier/],
    ['- **Same** One\n- **same** Two', /the identifier "same" at line 10 stands twice/],
    ['- **A/B** One', /the identifier "A\/B" at line 9 holds a \//],
    ['- **A.** One', /the identifier "A\." at line 9 ends in a "\."/],
    ['The line.\n### Entry\nOne', /a heading stands under "## Decisions to be made during delivery" at line 10/],
    ['- **Good** One\nStray', /line 10, in the list under "## Decisions to be made during delivery", opens no "- " bullet/],
    ['The line.\n* **Good** One', /line 10, in the list under .*, opens no "- " bullet/],
    ['The line.\n1. **Good** One', /line 10, in the list under .*, opens no "- " bullet/],
    ['- **A** One\n## Decisions to be made during delivery\n- **B** Two', /the heading "## Decisions to be made during delivery" stands 2 times/],
  ];
  for (const [decisions, expected] of cases) {
    failsAlone(parseIdeaDocument(sample({ decisions })), 'decisions', expected);
  }
});

test('a merge-conflict marker fails all three parts and names the marker', () => {
  for (const marker of ['<<<<<<< HEAD', '=======', '>>>>>>> other']) {
    const message = `idea.md holds a merge-conflict marker at line 2: ${marker}`;
    const failed = { state: 'failed', message };
    assert.deepStrictEqual(parseIdeaDocument(`# T\n${marker}\n## Goal\nG\n`), {
      title: 'T',
      goal: failed,
      questions: failed,
      decisions: failed,
    });
  }
  assert.strictEqual(content(parseIdeaDocument('# T\n## Goal\nG\n## More\nUnderlined\n==========\n').goal), 'G');
});

test('the handover mark names the mission above the questions left standing', () => {
  const document = parseIdeaDocument(sample({ questions: `\n${MARK}\n\n### Good question\nWhat is it?` }));
  assert.deepStrictEqual(document, { title: 'Sample', ...GOOD, handover: { mission: 'lib/mission_guide/' } });
  assert.deepStrictEqual(content(parseIdeaDocument(sample({ questions: MARK })).questions), []);
});

test('only the first line of the open questions is the mark', () => {
  for (const text of [
    sample({}),
    sample({ goal: MARK }),
    sample({ questions: `### Title\n${MARK}` }),
    '# T\n## Goal\nG',
  ]) {
    assert.strictEqual(parseIdeaDocument(text).handover, undefined);
  }
});

test('the mark is read while the questions under it fail', () => {
  const twice = parseIdeaDocument(sample({ questions: `${MARK}\n### A\nA?\n### A\nB?` }));
  failsAlone(twice, 'questions', /stands twice/);
  assert.deepStrictEqual(twice.handover, { mission: 'lib/mission_guide/' });

  const stray = parseIdeaDocument(sample({ questions: `${MARK}\nMore.` }));
  failsAlone(stray, 'questions', /line 6, under "## Open questions", belongs to no open question/);

  const pathless = parseIdeaDocument(sample({ questions: 'Handed over as a mission.' }));
  failsAlone(pathless, 'questions', /the handover mark at line 5 names no mission's path/);
  assert.deepStrictEqual(pathless.handover, {});
});

test('reading from disk reports a missing file, a read one, and one that cannot be read', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-idea-'));
  try {
    const file = path.join(directory, 'idea.md');
    assert.deepStrictEqual(readIdeaDocument(file), { state: 'missing', file });

    fs.writeFileSync(file, WHOLE);
    assert.deepStrictEqual(readIdeaDocument(file), { state: 'read', file, document: parseIdeaDocument(WHOLE) });

    const unreadable = readIdeaDocument(directory);
    assert.ok(unreadable.state === 'read');
    for (const part of [unreadable.document.goal, unreadable.document.questions, unreadable.document.decisions]) {
      assert.ok(part.state === 'failed');
      assert.match(part.message, /^idea\.md could not be read: /);
    }
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
