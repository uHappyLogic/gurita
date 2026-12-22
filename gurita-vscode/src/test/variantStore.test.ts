import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  Recipe,
  buttonRecipe,
  defaultVariant,
  mergeRecipes,
  overlayVariantStore,
  pageRecipes,
  parseOwnRecipes,
  parseProjectRecipes,
  parseShippedRecipes,
  readRecipes,
  variantOrigin,
} from '../recipes';
import {
  DEFAULT_VARIANT_STORE_FILE,
  VariantStoreError,
  emptyVariantStore,
  parseVariantStore,
  readVariantStore,
  serializeVariantStore,
  variantStoreFile,
} from '../variantStore';

const FIXTURES = path.join(__dirname, '..', '..', 'src', 'test', 'fixtures', 'recipes');
const SHIPPED = path.join(FIXTURES, 'shipped.md');
const OWN = path.join(FIXTURES, 'own.md');
const STORE = path.join(FIXTURES, 'store.json');

function merged(): Recipe[] {
  return mergeRecipes(parseShippedRecipes(fs.readFileSync(SHIPPED, 'utf8'), SHIPPED), parseOwnRecipes(fs.readFileSync(OWN, 'utf8'), OWN));
}

function byName(recipes: Recipe[], name: string): Recipe {
  const found = recipes.find((recipe) => recipe.name === name);
  assert.ok(found, `no recipe named ${name}`);
  return found;
}

/** Each recipe's group, name, and variants, each variant by its name and where it comes from. */
function outline(recipes: Recipe[]): [string, string, [string, string][]][] {
  return recipes.map((recipe) => [recipe.group, recipe.name, recipe.variants.map((variant): [string, string] => [variant.name, variantOrigin(variant)])]);
}

/** A temporary store file holding `text`, removed by the caller through the returned directory. */
function tempStore(text: string): { dir: string; file: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-variant-store-'));
  const file = path.join(dir, 'variants.json');
  fs.writeFileSync(file, text);
  return { dir, file };
}

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'variantStore.ts'), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]vscode['"]|require\(\s*['"]vscode['"]\s*\)/);
});

test('the variant store is ~/.gurita/variants.json, beside the default own recipe file', () => {
  assert.strictEqual(DEFAULT_VARIANT_STORE_FILE, '~/.gurita/variants.json');
  assert.strictEqual(variantStoreFile('/home/someone'), '/home/someone/.gurita/variants.json');
  assert.strictEqual(variantStoreFile('/home/someone/'), '/home/someone/.gurita/variants.json');
});

test('a store file is read with JSON.parse into its records, the harness part kept as read', () => {
  const store = readVariantStore(STORE);
  assert.strictEqual(store.variants.length, 7);
  assert.deepStrictEqual(store.variants[0], {
    recipe: 'Variants',
    name: 'On Antigravity at xhigh',
    lines: ['agy -p "/gurita:complete-all-tasks --mission <path>" --model "claude-opus-5-5" --effort xhigh;'],
    copies: { name: 'On Antigravity', origin: 'shipped' },
  });
  assert.deepStrictEqual(store.variants[2], {
    recipe: 'Chain',
    name: 'Chain on Sonnet',
    lines: ['claude -p "/gurita:review-mission-requirements --mission <path>" --model "sonnet" --effort medium;'],
  });
  assert.deepStrictEqual(store.hidden[0], { recipe: 'Variants', name: 'Empty variant', origin: 'shipped' });
  assert.deepStrictEqual(store.defaults[0], { recipe: 'Chain', name: 'Chain on Sonnet', origin: 'stored' });
  assert.deepStrictEqual(store.harnesses, { kept: ['as', 'read'] });
  assert.deepStrictEqual(parseVariantStore('{}', STORE), emptyVariantStore(), 'a missing part holds nothing');
});

test('a stored variant remembers the variant of its own recipe it was made from, written back as read, a recipe named beside it not read', () => {
  const text = JSON.stringify({
    variants: [
      { recipe: 'A', name: 'custom 1', lines: ['echo one'], from: { name: 'default', origin: 'shipped' } },
      { recipe: 'A', name: 'Copy', lines: ['echo two'], from: { name: 'custom 1', origin: 'stored' } },
      {
        recipe: 'B',
        name: 'B',
        lines: ['echo three'],
        copies: { name: 'default', origin: 'shipped', recipe: 'A' },
        from: { name: 'default', origin: 'own', recipe: 'A' },
      },
    ],
  });
  const store = parseVariantStore(text, STORE);
  assert.deepStrictEqual(store.variants.map((each) => [each.from, each.copies]), [
    [{ name: 'default', origin: 'shipped' }, undefined],
    [{ name: 'custom 1', origin: 'stored' }, undefined],
    [{ name: 'default', origin: 'own' }, { name: 'default', origin: 'shipped' }],
  ], "each names a variant of the record's own recipe, another recipe named in it left unread");
  assert.deepStrictEqual(parseVariantStore(serializeVariantStore(store), STORE), store, 'the store is written back as read');
  const written = JSON.parse(serializeVariantStore(store)).variants[2];
  assert.deepStrictEqual([written.copies, written.from], [{ name: 'default', origin: 'shipped' }, { name: 'default', origin: 'own' }], 'no recipe is written into either');
});

test('a missing store file holds nothing, and a store not in its form is refused naming the file', () => {
  const missing = path.join(os.tmpdir(), `gurita-no-such-variants-${process.pid}.json`);
  assert.deepStrictEqual(readVariantStore(missing), emptyVariantStore());
  for (const text of [
    'not json',
    '[]',
    '{"variants": {}}',
    '{"variants": [{"recipe": "A", "name": "B"}]}',
    '{"variants": [{"recipe": "A", "name": "B", "lines": [1]}]}',
    '{"variants": [{"recipe": "A", "name": "B", "lines": [], "copies": {"name": "C", "origin": "stored"}}]}',
    '{"variants": [{"recipe": "A", "name": "B", "lines": [], "from": {"name": "C", "origin": "elsewhere"}}]}',
    '{"variants": [{"recipe": "A", "name": "B", "lines": [], "from": {"origin": "shipped"}}]}',
    '{"changes": {}}',
    '{"changes": [{"recipe": "A", "name": "B", "origin": "stored", "lines": []}]}',
    '{"changes": [{"recipe": "A", "name": "B", "origin": "shipped"}]}',
    '{"changes": [{"recipe": "A", "name": "B", "origin": "shipped", "lines": ["x"]}]}',
    '{"changes": [{"recipe": "A", "name": "B", "origin": "shipped", "lines": [{"model": ""}]}]}',
    '{"changes": [{"recipe": "A", "name": "B", "origin": "shipped", "lines": [{"nth": 0}]}]}',
    '{"changes": [{"recipe": "A", "name": "B", "origin": "shipped", "lines": [{"harness": "vim"}]}]}',
    '{"changes": [{"recipe": "A", "name": "B", "origin": "shipped", "lines": [{"on": "vim"}]}]}',
    '{"changes": [{"recipe": "A", "name": "B", "origin": "shipped", "lines": [{"form": "sideways"}]}]}',
    '{"hidden": [{"recipe": "A", "name": "B", "origin": "stored"}]}',
    '{"defaults": [{"recipe": "A", "name": "B", "origin": "elsewhere"}]}',
    '{"defaults": [{"recipe": "A", "origin": "shipped"}]}',
  ]) {
    assert.throws(
      () => parseVariantStore(text, '/home/someone/.gurita/variants.json'),
      (error: unknown) => error instanceof VariantStoreError && error.message.includes('/home/someone/.gurita/variants.json'),
      text,
    );
  }
});

test('the picks kept for a changed variant are read and written back as read, the part left out while none stand', () => {
  const changes = [
    {
      recipe: 'Chain',
      name: 'team',
      origin: 'project',
      lines: [
        { skill: 'derive-tasks', nth: 2, harness: 'codex', form: 'interactive', model: 'gpt-6-luna', effort: 'high' },
        { model: 'sonnet', on: 'claude' },
      ],
    },
  ];
  const store = parseVariantStore(JSON.stringify({ changes }), STORE);
  assert.deepStrictEqual(store.changes, changes);
  assert.deepStrictEqual(JSON.parse(serializeVariantStore(store)).changes, changes);
  assert.ok(!('changes' in JSON.parse(serializeVariantStore(emptyVariantStore()))));
});

test('the store names a project variant by the origin project in its copy, from, hide, and default records, written back as read', () => {
  const text = JSON.stringify({
    variants: [
      { recipe: 'Chain', name: 'Team renamed', lines: ['echo team'], copies: { name: 'team', origin: 'project' } },
      { recipe: 'Chain', name: 'custom 1', lines: ['echo changed'], from: { name: 'team', origin: 'project' } },
    ],
    hidden: [{ recipe: 'Ours', name: 'default', origin: 'project' }],
    defaults: [{ recipe: 'Ours', name: 'default', origin: 'project' }],
  });
  const store = parseVariantStore(text, STORE);
  assert.deepStrictEqual(store.variants[0].copies, { name: 'team', origin: 'project' });
  assert.deepStrictEqual(store.variants[1].from, { name: 'team', origin: 'project' });
  assert.deepStrictEqual(store.hidden, [{ recipe: 'Ours', name: 'default', origin: 'project' }]);
  assert.deepStrictEqual(store.defaults, [{ recipe: 'Ours', name: 'default', origin: 'project' }]);
  assert.deepStrictEqual(parseVariantStore(serializeVariantStore(store), STORE), store, 'the store is written back as read');
});

test("the store is laid over the three sources: a project variant is copied, hidden, and picked by its own origin, and a recipe name only the store holds forms no recipe", () => {
  const project = '/work/project/gurita_recipes.md';
  const merged = mergeRecipes(
    parseShippedRecipes('## Recipes\n\n### Chain\n```\necho shipped\n```\n', SHIPPED),
    parseOwnRecipes('### Chain\n#### team\n```\necho own team\n```\n\n### Mine\n```\necho mine\n```\n', OWN),
    parseProjectRecipes('### Chain\n#### team\n```\necho project team\n```\n\n### Ours\n#### a\n```\necho a\n```\n#### b\n```\necho b\n```\n', project),
  );
  const store = parseVariantStore(
    JSON.stringify({
      variants: [
        { recipe: 'Chain', name: 'Team renamed', lines: ['echo project team'], copies: { name: 'team', origin: 'project' } },
        { recipe: 'Only stored', name: 'kept', lines: ['echo stored'] },
      ],
      hidden: [{ recipe: 'Ours', name: 'a', origin: 'project' }, { recipe: 'Chain', name: 'team', origin: 'shipped' }],
      defaults: [{ recipe: 'Chain', name: 'team', origin: 'own' }],
    }),
    STORE,
  );
  const overlaid = overlayVariantStore(merged, store, STORE);
  assert.deepStrictEqual(outline(overlaid), [
    ['shipped', 'Chain', [['default', 'shipped'], ['Team renamed', 'stored'], ['team', 'own']]],
    ['project', 'Ours', [['b', 'project']]],
    ['own', 'Mine', [['default', 'own']]],
  ]);
  assert.deepStrictEqual(byName(overlaid, 'Chain').variants[1].copies, { name: 'team', origin: 'project' }, "the copy stands in for the project's variant in its place");
  assert.strictEqual(defaultVariant(byName(overlaid, 'Chain')).lines[0], 'echo own team', 'a pick names its variant by origin, the own one beside the project one');
  const picked = overlayVariantStore(merged, parseVariantStore(JSON.stringify({ defaults: [{ recipe: 'Ours', name: 'b', origin: 'project' }] }), STORE), STORE);
  assert.strictEqual(defaultVariant(byName(picked, 'Ours')).name, 'b', "a project variant is picked by the origin project");
  assert.strictEqual(variantOrigin(defaultVariant(byName(picked, 'Ours'))), 'project');
});

test('the store is laid over the merged list: copies stand in place, hidden variants go, further stored variants follow', () => {
  const recipes = readRecipes(SHIPPED, OWN, STORE);
  assert.deepStrictEqual(outline(recipes), [
    ['shipped', 'Chain', [['default', 'shipped'], ['Chain on Sonnet', 'stored']]],
    ['shipped', 'Shell steps', [['default', 'shipped'], ['Copy of a variant no file holds', 'stored']]],
    ['shipped', 'Complete task (Claude Code)', [['default', 'shipped']]],
    ['shipped', 'Interactive task line', [['default', 'shipped']]],
    ['shipped', 'answer-open-question', [['default', 'shipped'], ['Answer on Sonnet', 'stored']]],
    ['shipped', 'Fenced heading', [['default', 'shipped']]],
    [
      'shipped',
      'Variants',
      [['On Claude Code', 'shipped'], ['On Antigravity at xhigh', 'stored'], ['On Claude Code', 'stored'], ['Own variant', 'own']],
    ],
    ['shipped', 'Complete task (Antigravity)', [['default', 'shipped'], ['default', 'own']]],
    ['shipped', 'Block before variants', [['Only variant', 'shipped']]],
    ['own', 'My first own recipe', [['default', 'own']]],
    ['own', 'My second own recipe', [['default', 'own']]],
    ['own', 'My variant recipe', [['First', 'own'], ['Second', 'own']]],
  ]);
  const variants = byName(recipes, 'Variants').variants;
  assert.deepStrictEqual(variants[1].lines, ['agy -p "/gurita:complete-all-tasks --mission <path>" --model "claude-opus-5-5" --effort xhigh;']);
  assert.deepStrictEqual(variants[1].copies, { name: 'On Antigravity', origin: 'shipped' });
  assert.strictEqual(variants[1].own, true, "a stored variant counts as the person's own");
  assert.strictEqual(variants[1].file, STORE);
  assert.deepStrictEqual(variants[0].lines, ['claude -p "/gurita:complete-all-tasks --mission <path>" --model "opus" --effort high;'], 'the shipped twin stays');
  assert.deepStrictEqual(variants[2].lines, ['claude -p "/gurita:complete-all-tasks --mission <path>" --model "sonnet" --effort xhigh;']);
  assert.deepStrictEqual(
    byName(recipes, 'Chain').variants[1].lines,
    ['claude -p "/gurita:review-mission-requirements --mission <path>" --model "sonnet" --effort medium;'],
    'of a stored name repeated within one recipe the first is kept',
  );
  assert.ok(!recipes.some((recipe) => recipe.name === 'Two fences'), 'a recipe every variant of which is hidden is dropped');
  assert.ok(!recipes.some((recipe) => recipe.name === 'No such recipe'), 'a hiding record naming nothing adds nothing');
  assert.ok(!recipes.some((recipe) => recipe.name === 'Complete task (Sonnet)'), 'a stored variant of a recipe no file holds forms no recipe');
  assert.strictEqual(byName(recipes, 'Chain').stage, 'additional-review', 'a recipe keeps its stage');
});

test('the records of a retired recipe name are passed over, the store left as it stands, and join the recipe once a recipe file holds the name', () => {
  const RETIRED = 'ask-in-mission-context';
  const { dir, file } = tempStore(
    JSON.stringify({
      variants: [
        { recipe: RETIRED, name: 'Renamed', lines: ['echo renamed <path>'], copies: { name: 'default', origin: 'own' } },
        { recipe: RETIRED, name: 'custom 1', lines: ['echo custom <path>'] },
      ],
      hidden: [{ recipe: RETIRED, name: 'Dropped', origin: 'own' }],
      defaults: [{ recipe: RETIRED, name: 'custom 1', origin: 'stored' }],
    }),
  );
  try {
    const before = fs.readFileSync(file, 'utf8');
    const recipes = readRecipes(SHIPPED, OWN, file);
    assert.deepStrictEqual(recipes, merged(), 'the list reads as without a store');
    assert.ok(!pageRecipes(recipes, ['path']).some((entry) => entry.name === RETIRED), 'no page draws the retired name');
    assert.strictEqual(buttonRecipe(recipes, RETIRED, ['path']).state, 'refused');
    const own = path.join(dir, 'own.md');
    fs.writeFileSync(own, `### ${RETIRED}\n\`\`\`\necho own <path>\n\`\`\`\n`);
    const held = byName(readRecipes(SHIPPED, own, file), RETIRED);
    assert.deepStrictEqual(outline([held]), [['own', RETIRED, [['Renamed', 'stored'], ['custom 1', 'stored']]]]);
    assert.strictEqual(defaultVariant(held).name, 'custom 1', 'the pick stands again');
    fs.writeFileSync(own, `### ${RETIRED}\n#### Dropped\n\`\`\`\necho dropped\n\`\`\`\n#### Kept\n\`\`\`\necho kept\n\`\`\`\n`);
    assert.deepStrictEqual(
      outline([byName(readRecipes(SHIPPED, own, file), RETIRED)]),
      [['own', RETIRED, [['Kept', 'own'], ['Renamed', 'stored'], ['custom 1', 'stored']]]],
      'and so does the hiding record',
    );
    const project = path.join(dir, 'gurita_recipes.md');
    fs.writeFileSync(project, `### ${RETIRED}\n\`\`\`\necho project <path>\n\`\`\`\n`);
    assert.deepStrictEqual(
      outline([byName(readRecipes(SHIPPED, OWN, file, project), RETIRED)]),
      [['project', RETIRED, [['default', 'project'], ['Renamed', 'stored'], ['custom 1', 'stored']]]],
      "the project's recipe file holds the name as well as the own one does",
    );
    assert.strictEqual(fs.readFileSync(file, 'utf8'), before, 'nothing is deleted from the store or moved');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a stored variant is classified by its lines as any variant is', () => {
  const recipes = readRecipes(SHIPPED, OWN, STORE);
  const stored = byName(recipes, 'answer-open-question').variants[1];
  assert.deepStrictEqual(stored.knownPlaceholders, ['path', 'Short Title', 'answer text']);
  assert.deepStrictEqual(stored.unknownPlaceholders, []);
});

test("a recipe's default is its picked variant, the copy standing in for a picked original, and otherwise its first", () => {
  const recipes = readRecipes(SHIPPED, OWN, STORE);
  const defaults = (name: string): [string, string] => {
    const chosen = defaultVariant(byName(recipes, name));
    return [chosen.name, variantOrigin(chosen)];
  };
  assert.deepStrictEqual(defaults('Chain'), ['Chain on Sonnet', 'stored'], "a recipe's first pick is the one read");
  assert.deepStrictEqual(defaults('Variants'), ['On Antigravity at xhigh', 'stored'], 'a pick of a copied variant is its copy');
  assert.deepStrictEqual(defaults('answer-open-question'), ['Answer on Sonnet', 'stored']);
  assert.deepStrictEqual(defaults('Fenced heading'), ['default', 'shipped'], 'a pick naming no listed variant falls back to the first');
  assert.deepStrictEqual(defaults('Block before variants'), ['Only variant', 'shipped']);
  assert.deepStrictEqual(defaults('Shell steps'), ['default', 'shipped'], 'with no pick the first variant in order');
  assert.deepStrictEqual(byName(recipes, 'Chain').picked, { name: 'Chain on Sonnet', origin: 'stored' });
  assert.strictEqual(byName(recipes, 'Shell steps').picked, undefined);
});

test('the default is worked out afresh at each read and never written', () => {
  const { dir, file } = tempStore('{"defaults": [{"recipe": "Variants", "name": "Own variant", "origin": "own"}]}');
  try {
    const before = fs.readFileSync(file, 'utf8');
    assert.strictEqual(defaultVariant(byName(readRecipes(SHIPPED, OWN, file), 'Variants')).name, 'Own variant');
    assert.strictEqual(fs.readFileSync(file, 'utf8'), before, 'reading writes nothing');
    fs.writeFileSync(file, '{"hidden": [{"recipe": "Variants", "name": "On Claude Code", "origin": "shipped"}]}');
    const after = byName(readRecipes(SHIPPED, OWN, file), 'Variants');
    assert.strictEqual(defaultVariant(after).name, 'On Antigravity', 'with the pick gone the first listed variant is the default');
    assert.strictEqual(defaultVariant(after).own, false);
    assert.strictEqual(fs.readFileSync(file, 'utf8'), '{"hidden": [{"recipe": "Variants", "name": "On Claude Code", "origin": "shipped"}]}', 'reading writes nothing');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("the page's button and the fixed-name buttons take the default", () => {
  const recipes = readRecipes(SHIPPED, OWN, STORE);
  const chain = pageRecipes(recipes, ['path']).find((entry) => entry.name === 'Chain');
  assert.ok(chain && chain.kind === 'runnable');
  assert.deepStrictEqual(chain.lines, ['claude -p "/gurita:review-mission-requirements --mission <path>" --model "sonnet" --effort medium;']);
  const button = buttonRecipe(recipes, 'answer-open-question', ['path', 'Short Title', 'answer text']);
  assert.ok(button.state === 'found');
  assert.strictEqual(button.variant.name, 'Answer on Sonnet');
  assert.deepStrictEqual(button.variant.lines, ['claude -p "/gurita:answer-open-question --mission <path> <Short Title>. <answer text>" --model "sonnet";']);
});

test('readRecipes with a missing or empty store reads as without one', () => {
  const missing = path.join(os.tmpdir(), `gurita-no-such-variants-${process.pid}.json`);
  assert.deepStrictEqual(readRecipes(SHIPPED, OWN, missing), merged());
  assert.deepStrictEqual(overlayVariantStore(merged(), emptyVariantStore(), STORE), merged());
  assert.deepStrictEqual(readRecipes(SHIPPED, OWN), merged());
});
