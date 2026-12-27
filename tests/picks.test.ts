import { expect, test } from 'vitest';
import { buildPicks, isFresh } from '../src/lib/picks.ts';
import { toPlayers } from '../src/lib/players.ts';
import type { Article } from '../src/lib/types.ts';
import { boot, fixtures, lives } from './league.ts';

const events = [6, 7, 8].map((id) => ({ id, deadline_time: `2026-12-0${id}T11:00:00Z` }));
const next = [[1, 4], [2, 3]].map(([h, a]) => ({ event: 7, team_h: h, team_a: a, team_h_difficulty: 2, team_a_difficulty: 4 }));
const data = (change = {}) => ({ ...boot(change), events });
const player = (id: number) => toPlayers(boot()).find((p) => p.id === id)!;
const article = {
  season: '2026-27', gw: 6, video: { kind: 'long' },
  template: [{ player: player(24), percent: 90 }, { player: player(12), percent: 60 }],
  chips: [], captains: [],
  in: [{ player: player(34), count: 5, percent: 45 }, { player: player(44), count: 3, percent: 8 }],
  out: [{ player: player(14), count: 37, percent: 59 }],
} as unknown as Article;
const now = new Date('2026-12-06T20:00:00Z');
const picks = (change = {}) => buildPicks(data(change), [...fixtures, ...next], lives, article, now)!;
const at = (p: ReturnType<typeof picks>, pos: string) => p.positions.find((x) => x.pos === pos)!;

test('compares for the next gameweek, never offering what experts already own', () => {
  const p = picks();
  expect(p).toMatchObject({ gw: 7, deadline: '2026-12-07T11:00:00Z', expertsGw: 6 });
  const fwd = at(p, 'FWD');
  expect(fwd.experts.map((x) => x.player.id).sort()).toEqual([24, 34]);
  expect(fwd.challengers.map((x) => x.player.id).sort()).toEqual([14, 44]);
  expect(fwd.challengers[0].player.id).toBe(14);
  expect(fwd.challengers[0]).toMatchObject({ beats: 2, sold: 37 });
  expect(fwd.challengers[0].matches[0]).toMatchObject({ opponent: 'T4', home: true, difficulty: 2 });
});

test('leaves out doubtful players', () => {
  const ids = at(picks({ 14: { status: 'd', chance_of_playing_next_round: 50 } }), 'FWD').challengers.map((x) => x.player.id);
  expect(ids).not.toContain(14);
});

test('has nothing to say after the last gameweek', () => {
  expect(buildPicks(data(), fixtures, lives, article, new Date('2027-06-01T00:00:00Z'))).toBeNull();
});

test('brings chip advice for the same gameweek', () => {
  const chips = [{ name: '3xc', start_event: 1, stop_event: 8 }, { name: 'bboost', start_event: 1, stop_event: 8 }];
  const withChips = { ...article, chips: [], captains: [] };
  const p = buildPicks({ ...data(), chips }, [...fixtures, ...next], lives, withChips, now, [{ name: 'bboost', event: 3 }])!;
  expect(p.chips).toMatchObject({ gw: 7, expertsGw: 6, personal: true });
  expect(p.chips.now.map((c) => c.name)).toEqual(['3xc']);
});

test('is refreshed after six hours, a new article or a new gameweek', () => {
  const p = picks();
  const later = (h: number) => new Date(now.getTime() + h * 3_600_000);
  expect(isFresh(p, article, later(5))).toBe(true);
  expect(isFresh(p, article, later(7))).toBe(false);
  expect(isFresh(p, { ...article, gw: 7 }, later(1))).toBe(false);
  expect(isFresh({ ...p, deadline: later(1).toISOString() }, article, later(2))).toBe(false);
  expect(isFresh(null, article, now)).toBe(false);
  expect(isFresh({ ...p, chips: undefined } as any, article, now)).toBe(false); // made before chips existed
});
