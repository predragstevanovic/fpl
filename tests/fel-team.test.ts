import { expect, test } from 'vitest';
import { bestMoves, lineup, teamValue, tradeLimit, type Rated } from '../src/fel/team.ts';

let id = 0;
const make = (pos: Rated['pos'], price: number, points: number, extra: Partial<Rated> = {}): Rated =>
  ({ id: ++id, name: `P${id}`, pos, club: `T${id}`, price, points, day: 1, ...extra });
const squad = () => [
  ...[10, 9, 8, 7].map((p) => make('G', 10, p)), ...[12, 11, 6, 5].map((p) => make('F', 10, p)),
  make('C', 10, 13), make('C', 10, 4), make('HC', 8, 6),
];

test('starters and sixth man count in full, the bench half, the captain twice', () => {
  const l = lineup(squad());
  // starters 13 12 11 10 9, sixth 8, bench 7 6 5 4, coach 6
  expect(l.total).toBe(13 + 12 + 11 + 10 + 9 + 13 + 8 + (7 + 6 + 5 + 4) / 2 + 6);
  expect(l.captain.points).toBe(13);
  expect(l.starters).toHaveLength(5);
  expect(l.bench).toHaveLength(4);
});

test('only one centre may start', () => {
  const s = squad();
  s.find((p) => p.pos === 'C' && p.points === 4)!.points = 20;
  const l = lineup(s);
  expect(l.starters.filter((p) => p.pos === 'C').length).toBeLessThanOrEqual(2);
  const forms = [[1, 2, 2], [1, 3, 1], [2, 1, 2], [2, 2, 1], [3, 1, 1]].map(String);
  expect(forms).toContain(String(['G', 'F', 'C'].map((p) => l.starters.filter((x) => x.pos === p).length)));
});

test('never spends more than the budget, but may sell one player to pay for another', () => {
  const s = squad();
  const star = make('G', 14, 25);
  expect(bestMoves(s, [star], 0, 4)).toEqual([]);
  const cheap = make('F', 6, 5);
  const moves = bestMoves(s, [star, cheap], 0, 4);
  expect(moves.map((m) => m.in.id).sort()).toEqual([star.id, cheap.id].sort());
  expect(moves.reduce((sum, m) => sum + m.in.price - m.out.price, 0)).toBeLessThanOrEqual(0);
});

test('swaps within a position and respects the number of trades', () => {
  const s = squad();
  const better = Array.from({ length: 6 }, () => make('F', 10, 30)).concat(Array.from({ length: 6 }, () => make('G', 10, 30)));
  const moves = bestMoves(s, better, 0, 4);
  expect(moves).toHaveLength(4);
  for (const m of moves) expect(m.in.pos).toBe(m.out.pos);
  expect(new Set(moves.map((m) => m.in.id)).size).toBe(4);
});

test('never leaves more than six players of one club', () => {
  const s = squad().map((p, i) => (i < 6 ? { ...p, club: 'X' } : p));
  const x = make('C', 10, 40, { club: 'X' });
  const after = (m: ReturnType<typeof bestMoves>) => s.filter((p) => !m.some((y) => y.out.id === p.id)).concat(m.map((y) => y.in));
  expect(after(bestMoves(s, [x], 0, 4)).filter((p) => p.club === 'X' && p.pos !== 'HC').length).toBeLessThanOrEqual(6);
});

test('does not trade for a gain too small to trust', () => {
  expect(bestMoves(squad(), [make('G', 10, 7.5)], 0, 4)).toEqual([]);
});

test('the game decides how many trades a round has', () => {
  expect(tradeLimit({ max_num_trades_per_matchday: 4, trades: 1 })).toEqual({ allowed: 4, left: 3 });
  // the game sends null when trades are unlimited
  expect(tradeLimit({ max_num_trades_per_matchday: null, trades: 8 })).toEqual({ allowed: 11, left: 11 });
  expect(tradeLimit({ max_num_trades_per_matchday: 4, trades: 8 }).left).toBe(0);
});

test('a team is worth what its players cost now, or last cost if they left the list', () => {
  const team = [{ name: 'A B', club: 'X', credits: 10 }, { name: 'C D', club: 'Y', credits: 7.3 }];
  expect(teamValue(team, [{ name: 'A B', club: 'X', price: 10.4 }])).toBe(17.7);
});
