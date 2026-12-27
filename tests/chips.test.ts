import { expect, test } from 'vitest';
import { chipAdvice } from '../src/lib/chips.ts';
import { toPlayers } from '../src/lib/players.ts';
import type { Article } from '../src/lib/types.ts';
import { boot, fixtures, lives } from './league.ts';

const window = (name: string, start_event: number, stop_event: number) => ({ name, start_event, stop_event, number: 1 });
const NAMES = ['wildcard', 'freehit', 'bboost', '3xc'];
const chips = [...NAMES.map((n) => window(n, 1, 8)), ...NAMES.map((n) => window(n, 9, 12))];
const events = [6, 7, 8, 9, 10, 11, 12].map((id) => ({ id, deadline_time: `2026-12-${String(id).padStart(2, '0')}T11:00:00Z` }));
const match = (event: number, h: number, a: number) => ({ event, team_h: h, team_a: a, team_h_difficulty: 2, team_a_difficulty: 4 });
// Club 1 meets the weakest defence at home in GW8.
const normal = [match(7, 3, 1), match(7, 2, 4), match(8, 1, 4), match(8, 2, 3), match(9, 1, 2), match(9, 3, 4), match(10, 1, 3), match(10, 2, 4)];
const player = (id: number) => toPlayers(boot()).find((p) => p.id === id)!;
const article = (change = {}) => ({
  season: '2026-27', gw: 7, video: { kind: 'long' }, in: [], out: [], chipPlans: [],
  template: [14, 24, 13, 23, 33].map((id) => ({ player: player(id), percent: 60 })),
  captains: [{ player: player(13), percent: 76 }],
  chips: [{ chip: 'Triple Captain', percent: 5 }, { chip: 'Free Hit', percent: 3 }],
  ...change,
}) as unknown as Article;
const advice = ({ gw = 7, used = null as any, a = article(), games = normal, change = {} } = {}) =>
  chipAdvice({ ...boot(change), events, chips }, [...fixtures, ...games], lives, a, gw, used);
const chip = (r: ReturnType<typeof advice>, name: string) => r.now.find((c) => c.name === name)!;

test('a chip that expires soon goes to the best gameweek left', () => {
  const tc = chip(advice(), '3xc');
  expect(tc).toMatchObject({ until: 8, verdict: 'wait', gw: 8, experts: 5 });
  expect(tc.options.map((o) => o.gw)).toEqual([7, 8]);
  expect(tc.options[1]).toMatchObject({ player: { id: 13 }, captain: 76 });
  expect(tc.options[1].points).toBeGreaterThan(tc.options[0].points!);
});

test('in the last gameweek of its window the chip is played', () => {
  expect(chip(advice({ gw: 8, a: article({ gw: 8 }) }), '3xc')).toMatchObject({ verdict: 'play', gw: 8 });
});

test('a player who may not play is never the Triple Captain', () => {
  const tc = chip(advice({ change: { 13: { status: 'i', chance_of_playing_next_round: 0 } } }), '3xc');
  expect(tc.options.every((o) => o.player!.id !== 13)).toBe(true);
});

test('shows only the chips that are left, and the next set', () => {
  const r = advice({ used: [{ name: 'bboost', event: 2 }, { name: 'freehit', event: 3 }, { name: 'wildcard', event: 6 }] });
  expect(r.now.map((c) => c.name)).toEqual(['3xc']);
  expect(r.next).toEqual({ from: 9, names: ['3xc', 'bboost', 'freehit', 'wildcard'] });
  expect(r.personal).toBe(true);
});

test('a chip used in the first set comes back in the second', () => {
  const r = advice({ gw: 9, a: article({ gw: 9 }), used: [{ name: '3xc', event: 8 }] });
  expect(r.now.map((c) => c.name)).toEqual(['3xc', 'bboost', 'freehit', 'wildcard']);
  expect(r.next).toBeNull();
});

test('early in a set chips are kept for a double gameweek', () => {
  const plain = advice({ gw: 9, a: article({ gw: 9 }) });
  expect(chip(plain, '3xc')).toMatchObject({ verdict: 'keep', gw: null });
  const double = advice({ gw: 9, a: article({ gw: 9 }), games: [...normal, match(10, 1, 4)] });
  expect(chip(double, '3xc')).toMatchObject({ verdict: 'wait', gw: 10, reason: 'double' });
});

test('the Free Hit is for the gameweek in which the experts\' players have no match', () => {
  const blank = normal.filter((f) => f.event !== 10);
  const r = advice({ gw: 9, a: article({ gw: 9 }), games: [...blank, match(10, 3, 4)] });
  expect(chip(r, 'freehit')).toMatchObject({ verdict: 'wait', gw: 10, reason: 'blank', missing: 4 });
});

test('a chip that many experts play now is recommended now', () => {
  const r = advice({ gw: 9, a: article({ gw: 9, chips: [{ chip: 'Wildcard', percent: 34 }] }) });
  expect(chip(r, 'wildcard')).toMatchObject({ verdict: 'play', gw: 9, reason: 'experts', experts: 34 });
});

test('last gameweek\'s chip shares are not read as this gameweek\'s', () => {
  const r = advice({ gw: 9, a: article({ gw: 8, chips: [{ chip: 'Wildcard', percent: 34 }] }) });
  expect(chip(r, 'wildcard')).toMatchObject({ verdict: 'keep', experts: 34 });
});

test('works with articles made before chip plans were read', () => {
  expect(advice({ a: article({ chipPlans: undefined }) }).now).toHaveLength(4);
});

test('the Triple Captain is one of the experts\' captains, even if another player projects better', () => {
  const a = article({ captains: [{ player: player(24), percent: 60 }, { player: player(13), percent: 3 }] });
  expect(chip(advice({ a }), '3xc').options.map((o) => o.player!.id)).toEqual([24, 24]);
});

test('without a usable captain any of the experts\' players may be the Triple Captain', () => {
  expect(chip(advice({ a: article({ captains: [] }) }), '3xc').options[1].player!.id).toBe(13);
});
