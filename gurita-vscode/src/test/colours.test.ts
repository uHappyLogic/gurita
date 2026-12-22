import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { WorkspaceStorage } from '../assignmentStores';
import { COLOURS_KEY, COLOUR_PALETTE, Colours, ideaColour, keepColours, keptColours, missionColour, readColours, storedColours } from '../colours';
import type { Idea } from '../ideas';
import { Standing, standingOf } from '../keptMarks';

// The colour of each live mission and each idea, kept in the project's `workspaceState`: the first
// free pick, the spread reuse beyond the palette, the stored colour holding through re-reads and
// reloads, the idea's colour copied to the mission it was promoted to, and the colour freed once its
// mission or idea no longer stands, each kept through a stand-in for `workspaceState` that keeps what
// it is handed as JSON, as VS Code's does.

/** A stand-in for the project's `workspaceState`: each value kept as its JSON, as VS Code keeps it, by key. */
class Storage implements WorkspaceStorage {
  readonly values = new Map<string, unknown>();
  writes = 0;
  get(key: string): unknown {
    return this.values.get(key);
  }
  update(key: string, value: unknown): Promise<void> {
    this.writes += 1;
    this.values.set(key, JSON.parse(JSON.stringify(value)));
    return Promise.resolve();
  }
}

const [RED, GREEN, YELLOW, BLUE, MAGENTA, CYAN] = COLOUR_PALETTE;

/** Live missions at `missions`, and ideas at `ideas`, none handed over. */
function standing(missions: string[], ideas: string[] = []): Standing {
  return { missions, ideas: ideas.map((idea) => ({ path: idea })) };
}

const mission = (n: number): string => `gurita-vscode/mission_m${n}/`;
const idea = (n: number): string => `ideas/i${n}/`;

/** How many of the missions and ideas in `colours` carry each colour of the palette, in palette order. */
function counts(colours: Colours): number[] {
  const all = [...Object.values(colours.missions), ...Object.values(colours.ideas)];
  return COLOUR_PALETTE.map((colour) => all.filter((each) => each === colour).length);
}

test('the palette is the six chromatic terminal ANSI colours, by their theme colour ids, with no bright one', () => {
  assert.deepStrictEqual(COLOUR_PALETTE, ['terminal.ansiRed', 'terminal.ansiGreen', 'terminal.ansiYellow', 'terminal.ansiBlue', 'terminal.ansiMagenta', 'terminal.ansiCyan']);
});

test('the extension contributes no colour, and the sources hold no colour value of their own', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8'));
  assert.strictEqual(manifest.contributes.colors, undefined);
  const sources = path.join(__dirname, '..', '..', 'src');
  for (const file of fs.readdirSync(sources).filter((name) => name.endsWith('.ts'))) {
    const text = fs.readFileSync(path.join(sources, file), 'utf8');
    assert.doesNotMatch(text, /terminal\.ansiBright/, file);
    if (file === 'colours.ts') {
      assert.doesNotMatch(text, /#[0-9a-fA-F]{3,8}\b|rgba?\(/, file);
    }
  }
});

test('each mission and idea first seen gets the first palette colour no other one carries, the missions first', () => {
  const kept = keptColours({ missions: {}, ideas: {} }, standing([mission(1), mission(2)], [idea(1)]));
  assert.deepStrictEqual(kept, { missions: { [mission(1)]: RED, [mission(2)]: GREEN }, ideas: { [idea(1)]: YELLOW } });
});

test('the first free pick fills a colour no one carries before any later one', () => {
  const stored: Colours = { missions: { [mission(1)]: RED, [mission(3)]: YELLOW }, ideas: { [idea(1)]: MAGENTA } };
  const kept = keptColours(stored, standing([mission(1), mission(2), mission(3)], [idea(1), idea(2)]));
  assert.strictEqual(missionColour(kept, mission(2)), GREEN);
  assert.strictEqual(ideaColour(kept, idea(2)), BLUE);
});

test('beyond the palette a carried colour is reused, spread so none is carried by many more than the others', () => {
  const kept = keptColours({ missions: {}, ideas: {} }, standing([1, 2, 3, 4, 5, 6, 7, 8].map(mission), [1, 2, 3, 4, 5, 6].map(idea)));
  assert.deepStrictEqual(counts(kept), [3, 3, 2, 2, 2, 2]);
  assert.strictEqual(missionColour(kept, mission(7)), RED);
  assert.strictEqual(missionColour(kept, mission(8)), GREEN);
  assert.strictEqual(ideaColour(kept, idea(1)), YELLOW);
  assert.strictEqual(ideaColour(kept, idea(6)), GREEN);
  // A colour already carried more than the rest is passed over by the next pick.
  const crowded: Colours = { missions: { [mission(1)]: RED, [mission(2)]: RED, [mission(3)]: GREEN, [mission(4)]: YELLOW, [mission(5)]: BLUE, [mission(6)]: MAGENTA, [mission(7)]: CYAN }, ideas: {} };
  const next = keptColours(crowded, standing([1, 2, 3, 4, 5, 6, 7, 8].map(mission)));
  assert.strictEqual(missionColour(next, mission(8)), GREEN);
});

test('a stored colour holds through re-reads, a reload, and other missions and ideas coming and going', async () => {
  const storage = new Storage();
  const first = await keepColours(storage, standing([mission(1), mission(2)], [idea(1)]));
  assert.strictEqual(missionColour(first, mission(2)), GREEN);
  assert.deepStrictEqual(storedColours(storage), first);
  // A re-read of the same standing keeps every colour and writes nothing.
  const writes = storage.writes;
  assert.deepStrictEqual(await keepColours(storage, standing([mission(1), mission(2)], [idea(1)])), first);
  assert.strictEqual(storage.writes, writes);
  // Another mission coming and the first going leaves the second's colour as it was.
  await keepColours(storage, standing([mission(1), mission(2), mission(3)], [idea(1)]));
  const later = await keepColours(storage, standing([mission(2), mission(3)], [idea(1)]));
  assert.strictEqual(missionColour(later, mission(2)), GREEN);
  assert.strictEqual(ideaColour(later, idea(1)), YELLOW);
  assert.strictEqual(missionColour(later, mission(3)), BLUE);
  // A reload reads the stored value afresh: a new storage holding the same JSON gives the same colours.
  const reloaded = new Storage();
  reloaded.values.set(COLOURS_KEY, JSON.parse(JSON.stringify(storage.get(COLOURS_KEY))));
  assert.deepStrictEqual(await keepColours(reloaded, standing([mission(3), mission(2)], [idea(1)])), later);
  assert.strictEqual(reloaded.writes, 0);
});

test('a promoted mission takes the colour of the idea whose handover mark names its path, the pair one carrier', () => {
  const stored: Colours = { missions: { [mission(1)]: RED }, ideas: { [idea(1)]: GREEN, [idea(2)]: YELLOW } };
  const promoted: Standing = { missions: [mission(1), mission(2)], ideas: [{ path: idea(1) }, { path: idea(2), handedOverTo: mission(2) }, { path: idea(3) }] };
  const kept = keptColours(stored, promoted);
  assert.strictEqual(missionColour(kept, mission(2)), YELLOW);
  assert.strictEqual(ideaColour(kept, idea(2)), YELLOW);
  // The pair counts once, so the next idea takes blue, the first colour no carrier holds.
  assert.strictEqual(ideaColour(kept, idea(3)), BLUE);
  // An idea and its promoted mission both first seen share the one colour the mission is handed.
  const fresh = keptColours({ missions: {}, ideas: {} }, { missions: [mission(1)], ideas: [{ path: idea(1), handedOverTo: mission(1) }, { path: idea(2) }] });
  assert.deepStrictEqual(fresh, { missions: { [mission(1)]: RED }, ideas: { [idea(1)]: RED, [idea(2)]: GREEN } });
  // A mark naming no live mission pairs the idea with nothing.
  const unpaired = keptColours({ missions: {}, ideas: {} }, { missions: [mission(1)], ideas: [{ path: idea(1), handedOverTo: mission(9) }] });
  assert.deepStrictEqual(unpaired, { missions: { [mission(1)]: RED }, ideas: { [idea(1)]: GREEN } });
});

test('an entry whose mission or idea no longer stands is dropped, freeing its colour for the next one first seen', async () => {
  const storage = new Storage();
  await keepColours(storage, standing([mission(1), mission(2)], [idea(1)]));
  const dropped = await keepColours(storage, standing([mission(2)], []));
  assert.deepStrictEqual(dropped, { missions: { [mission(2)]: GREEN }, ideas: {} });
  assert.deepStrictEqual(storedColours(storage), dropped);
  const next = await keepColours(storage, standing([mission(2), mission(3)], [idea(2)]));
  assert.strictEqual(missionColour(next, mission(3)), RED);
  assert.strictEqual(ideaColour(next, idea(2)), YELLOW);
  // A promoted pair leaves together at the mission's finish, freeing their one colour.
  const pairStorage = new Storage();
  await keepColours(pairStorage, { missions: [mission(1), mission(2)], ideas: [{ path: idea(1), handedOverTo: mission(2) }] });
  const finished = await keepColours(pairStorage, standing([mission(1), mission(3)]));
  assert.strictEqual(missionColour(finished, mission(3)), GREEN);
});

test('while the ideas could not be read their entries stay and still count as carriers', () => {
  const stored: Colours = { missions: { [mission(1)]: RED }, ideas: { [idea(1)]: GREEN } };
  const kept = keptColours(stored, { missions: [mission(1), mission(2)], ideas: undefined });
  assert.deepStrictEqual(kept, { missions: { [mission(1)]: RED, [mission(2)]: YELLOW }, ideas: { [idea(1)]: GREEN } });
});

test('a stored value is read entry by entry, an entry not in form passed over', () => {
  assert.deepStrictEqual(readColours(undefined), { missions: {}, ideas: {} });
  assert.deepStrictEqual(readColours([RED]), { missions: {}, ideas: {} });
  const read = readColours({ missions: { [mission(1)]: RED, [mission(2)]: 'terminal.ansiBrightRed', [mission(3)]: '#ff0000', '': GREEN }, ideas: { [idea(1)]: 7, ['__proto__']: BLUE } });
  assert.deepStrictEqual(Object.keys(read.missions), [mission(1)]);
  assert.strictEqual(ideaColour(read, '__proto__'), BLUE);
  assert.strictEqual(ideaColour(read, idea(1)), undefined);
});

test('nothing is written while nothing stands and nothing is stored', async () => {
  const storage = new Storage();
  await keepColours(storage, standing([], []));
  assert.strictEqual(storage.writes, 0);
  assert.strictEqual(storage.get(COLOURS_KEY), undefined);
});

test('what stands is read from the live missions and the ideas, a handover mark naming its mission', () => {
  const ideas: Idea[] = [
    { path: idea(1), title: 'One', document: { goal: { state: 'read', content: '' }, questions: { state: 'read', content: [] }, decisions: { state: 'read', content: [] } }, state: { state: 'reviewed' } },
    { path: idea(2), title: 'Two', document: { goal: { state: 'read', content: '' }, questions: { state: 'read', content: [] }, decisions: { state: 'read', content: [] }, handover: { mission: mission(1) } }, state: { state: 'handed-over' } },
  ];
  const live = [{ path: mission(1), state: 'started' as const, title: 'M1' }];
  assert.deepStrictEqual(standingOf(live, { state: 'read', ideas }), { missions: [mission(1)], ideas: [{ path: idea(1), handedOverTo: undefined }, { path: idea(2), handedOverTo: mission(1) }] });
  assert.deepStrictEqual(standingOf(live, { state: 'failed', cause: 'unreadable' }), { missions: [mission(1)], ideas: undefined });
});
