import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { WorkspaceStorage } from '../assignmentStores';
import { COLOURS_KEY, COLOUR_PALETTE, keepColours, storedColours } from '../colours';
import { ICONS_KEY, ICON_SET, Icon, Icons, ideaIcon, keepIcons, keptIcons, missionIcon, readIcons, storedIcons } from '../icons';
import type { Standing } from '../keptMarks';

// The icon of each live mission and each idea, kept in the project's `workspaceState` by the rule the
// colours are kept by, over a set of its own: the set and what it leaves out, the first free pick, the
// reuse once the set is carried, the icon kept through re-reads, the idea's icon passed to its promoted
// mission, and the icon freed once its carrier no longer stands.

const PACKAGE = path.join(__dirname, '..', '..');

/** The codicons of VS Code 1.107.0, the engine floor: each id with its glyph's code point, two ids of one glyph sharing it. */
const FLOOR: Record<string, string> = JSON.parse(fs.readFileSync(path.join(PACKAGE, 'src', 'test', 'fixtures', 'codicons-1.107.0.json'), 'utf8'));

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

const NONE: Icons = { missions: {}, ideas: {} };
const mission = (n: number): string => `gurita-vscode/mission_m${n}/`;
const idea = (n: number): string => `ideas/i${n}/`;
const upTo = (n: number): number[] => Array.from({ length: n }, (_, index) => index + 1);

/** Live missions at `missions`, and ideas at `ideas`, none handed over. */
function standing(missions: string[], ideas: string[] = []): Standing {
  return { missions, ideas: ideas.map((each) => ({ path: each })) };
}

test('the set holds some 30 to 50 codicons, no two of one glyph, each standing at the engine floor', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(PACKAGE, 'package.json'), 'utf8'));
  assert.strictEqual(manifest.engines.vscode, '^1.107.0', 'the codicons are listed for the floor the manifest names');
  assert.ok(ICON_SET.length >= 30 && ICON_SET.length <= 50, `${ICON_SET.length} icons`);
  for (const icon of ICON_SET) {
    assert.ok(FLOOR[icon] !== undefined, `${icon} stands in 1.107.0`);
  }
  assert.strictEqual(new Set(ICON_SET.map((icon) => FLOOR[icon])).size, ICON_SET.length);
});

test('the set holds no icon drawn with a meaning of its own, no arrow, no state mark, and no logo, under any id of its glyph', () => {
  const manifest = fs.readFileSync(path.join(PACKAGE, 'package.json'), 'utf8');
  const commands = [...manifest.matchAll(/"\$\(([a-z-]+)\)"/g)].map((match) => match[1]);
  assert.ok(commands.includes('gear'), "the commands' icons are read from the manifest");
  const meanings = ['library', 'archive', 'pass', 'warning', 'eye', 'bell-dot', 'loading', 'rocket', 'lightbulb', ...commands];
  const states = ['check', 'check-all', 'pass-filled', 'error', 'info', 'question', 'close', 'bell', 'circle', 'circle-filled', 'circle-slash', 'sync', 'verified', 'unverified', 'stop-circle', 'play', 'debug-pause', 'debug-stop', 'lock', 'unlock', 'thumbsup', 'thumbsdown'];
  const logos = ['github', 'github-alt', 'github-inverted', 'octoface', 'twitter', 'azure', 'azure-devops', 'vscode', 'vscode-insiders', 'code-oss', 'copilot', 'python', 'mcp', 'git-lens', 'terminal-linux', 'terminal-ubuntu', 'terminal-debian'];
  const arrows = Object.keys(FLOOR).filter((id) => /arrow|chevron|triangle/.test(id));
  const left = new Map([...meanings, ...states, ...logos, ...arrows].map((id) => [FLOOR[id], id]));
  assert.ok(!left.has(undefined as unknown as string), 'every icon left out is one of the floor');
  for (const icon of ICON_SET) {
    assert.strictEqual(left.get(FLOOR[icon]), undefined, icon);
  }
});

test('each mission and idea first seen gets the first icon of the set no other one carries, the missions first', () => {
  const kept = keptIcons(NONE, standing([mission(1), mission(2)], [idea(1)]));
  assert.deepStrictEqual(kept, { missions: { [mission(1)]: ICON_SET[0], [mission(2)]: ICON_SET[1] }, ideas: { [idea(1)]: ICON_SET[2] } });
  // A gap among the carried ones is filled before any later icon.
  const stored: Icons = { missions: { [mission(1)]: ICON_SET[0], [mission(3)]: ICON_SET[2] }, ideas: { [idea(1)]: ICON_SET[4] } };
  const next = keptIcons(stored, standing([mission(1), mission(2), mission(3)], [idea(1), idea(2)]));
  assert.strictEqual(missionIcon(next, mission(2)), ICON_SET[1]);
  assert.strictEqual(ideaIcon(next, idea(2)), ICON_SET[3]);
});

test('every icon is unique until the whole set is carried, then a late one gets the icon the fewest carry and keeps it after one frees up', () => {
  const size = ICON_SET.length;
  const missions = upTo(size - 3).map(mission);
  const ideas = upTo(3).map(idea);
  const full = keptIcons(NONE, standing(missions, ideas));
  assert.deepStrictEqual([...Object.values(full.missions), ...Object.values(full.ideas)], [...ICON_SET], 'the set is handed out whole, in its order');
  const late = keptIcons(full, standing(missions, [...ideas, idea(4), idea(5)]));
  assert.strictEqual(ideaIcon(late, idea(4)), ICON_SET[0]);
  assert.strictEqual(ideaIcon(late, idea(5)), ICON_SET[1]);
  // The third icon's carrier goes: the late ones keep theirs, and the freed one is the next pick.
  const left = missions.filter((each) => each !== mission(3));
  const freed = keptIcons(late, standing(left, [...ideas, idea(4), idea(5)]));
  assert.strictEqual(ideaIcon(freed, idea(4)), ICON_SET[0]);
  assert.strictEqual(ideaIcon(freed, idea(5)), ICON_SET[1]);
  const next = keptIcons(freed, standing(left, [...ideas, idea(4), idea(5), idea(6)]));
  assert.strictEqual(ideaIcon(next, idea(6)), ICON_SET[2]);
});

test('an icon holds through re-reads, a reload, and others coming and going, nothing written while nothing changes', async () => {
  const storage = new Storage();
  const first = await keepIcons(storage, standing([mission(1), mission(2)], [idea(1)]));
  assert.deepStrictEqual(storedIcons(storage), first);
  assert.deepStrictEqual(await keepIcons(storage, standing([mission(1), mission(2)], [idea(1)])), first);
  assert.strictEqual(storage.writes, 1);
  const later = await keepIcons(storage, standing([mission(2), mission(3)], [idea(1)]));
  assert.strictEqual(missionIcon(later, mission(2)), ICON_SET[1]);
  assert.strictEqual(ideaIcon(later, idea(1)), ICON_SET[2]);
  const reloaded = new Storage();
  reloaded.values.set(ICONS_KEY, JSON.parse(JSON.stringify(storage.get(ICONS_KEY))));
  assert.deepStrictEqual(await keepIcons(reloaded, standing([mission(3), mission(2)], [idea(1)])), later);
  assert.strictEqual(reloaded.writes, 0);
});

test("a promoted mission takes its idea's icon, the pair one carrier of it", () => {
  const stored = keptIcons(NONE, standing([mission(1)], [idea(1), idea(2)]));
  const promoted: Standing = { missions: [mission(1), mission(2)], ideas: [{ path: idea(1) }, { path: idea(2), handedOverTo: mission(2) }, { path: idea(3) }] };
  const kept = keptIcons(stored, promoted);
  assert.strictEqual(missionIcon(kept, mission(2)), ICON_SET[2]);
  assert.strictEqual(ideaIcon(kept, idea(2)), ICON_SET[2]);
  assert.strictEqual(ideaIcon(kept, idea(3)), ICON_SET[3]);
  // Counted once, the pair's icon is no more carried than any other when the whole set is.
  const missions = upTo(ICON_SET.length).map(mission);
  const crowd = keptIcons(NONE, { missions, ideas: [{ path: idea(1), handedOverTo: mission(1) }, { path: idea(2) }] });
  assert.strictEqual(ideaIcon(crowd, idea(1)), ICON_SET[0]);
  assert.strictEqual(ideaIcon(crowd, idea(2)), ICON_SET[0]);
});

test('an icon is freed once its mission or idea no longer stands, and none while the ideas could not be read', async () => {
  const storage = new Storage();
  await keepIcons(storage, standing([mission(1), mission(2)], [idea(1)]));
  const unread = await keepIcons(storage, { missions: [mission(1), mission(2), mission(3)], ideas: undefined });
  assert.strictEqual(ideaIcon(unread, idea(1)), ICON_SET[2]);
  assert.strictEqual(missionIcon(unread, mission(3)), ICON_SET[3]);
  const dropped = await keepIcons(storage, standing([mission(2), mission(3)]));
  assert.deepStrictEqual(dropped, { missions: { [mission(2)]: ICON_SET[1], [mission(3)]: ICON_SET[3] }, ideas: {} });
  const next = await keepIcons(storage, standing([mission(2), mission(3), mission(4)], [idea(2)]));
  assert.strictEqual(missionIcon(next, mission(4)), ICON_SET[0]);
  assert.strictEqual(ideaIcon(next, idea(2)), ICON_SET[2]);
});

test('the icon and the colour are kept side by side, neither choosing the other', async () => {
  assert.notStrictEqual(ICONS_KEY, COLOURS_KEY);
  const storage = new Storage();
  const colour = COLOUR_PALETTE[4];
  storage.values.set(COLOURS_KEY, { missions: { [mission(1)]: colour }, ideas: {} });
  await keepIcons(storage, standing([mission(1), mission(2)]));
  assert.deepStrictEqual(storedColours(storage), { missions: { [mission(1)]: colour }, ideas: {} });
  const icons = storedIcons(storage);
  assert.deepStrictEqual(Object.values(icons.missions), [ICON_SET[0], ICON_SET[1]]);
  await keepColours(storage, standing([mission(1), mission(2)]));
  assert.deepStrictEqual(storedColours(storage).missions, { [mission(1)]: colour, [mission(2)]: COLOUR_PALETTE[0] });
  assert.deepStrictEqual(storedIcons(storage), icons);
});

test('a stored icon out of the set is passed over, its carrier handed another', () => {
  const read = readIcons({ missions: { [mission(1)]: 'rocket', [mission(2)]: ICON_SET[0] }, ideas: { [idea(1)]: 7 } });
  assert.deepStrictEqual(read, { missions: { [mission(2)]: ICON_SET[0] }, ideas: {} });
  const icon: Icon | undefined = missionIcon(keptIcons(read, standing([mission(1), mission(2)])), mission(1));
  assert.strictEqual(icon, ICON_SET[1]);
});
