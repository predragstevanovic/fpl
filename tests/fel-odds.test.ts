import { expect, test } from 'vitest';
import { coachPoints, estimate, readOdds, type Outlook } from '../src/fel/odds.ts';

const book = (home: number, away: number, spread: number, total: number) => ({ markets: [
  { key: 'h2h', outcomes: [{ name: 'Fenerbahce SK', price: home }, { name: 'Panathinaikos BC', price: away }] },
  { key: 'spreads', outcomes: [{ name: 'Fenerbahce SK', price: 1.9, point: spread }, { name: 'Panathinaikos BC', price: 1.9, point: -spread }] },
  { key: 'totals', outcomes: [{ name: 'Over', price: 1.9, point: total }, { name: 'Under', price: 1.9, point: total }] },
] });
const event = { home_team: 'Fenerbahce SK', away_team: 'Panathinaikos BC', commence_time: '2026-12-29T17:45:00Z', bookmakers: [book(1.5, 2.6, -5, 164), book(1.54, 2.5, -5, 166), book(1.5, 2.6, -6, 165)] };

test('turns the odds of several bookmakers into a chance to win and expected points', () => {
  const { outlook, unknown } = readOdds([event], [['FBT', 'PAO']]);
  expect(unknown).toEqual([]);
  expect(outlook.FBT).toMatchObject({ price: 1.5, own: 85, opp: 80, real: true });
  expect(outlook.PAO).toMatchObject({ price: 2.6, own: 80, opp: 85 });
  expect(outlook.FBT.win).toBeCloseTo(0.63, 1);
  expect(outlook.FBT.win + outlook.PAO.win).toBeCloseTo(1, 2);
});

test('works from the winner market alone, and ignores games of another round', () => {
  const only = { ...event, bookmakers: [{ markets: [event.bookmakers[0].markets[0]] }] };
  const { outlook } = readOdds([only], [['FBT', 'PAO']]);
  expect(outlook.FBT.own).toBeGreaterThan(outlook.FBT.opp);
  expect(readOdds([event], [['PAO', 'FBT']]).outlook).toEqual({});
});

test('says which clubs it does not recognise', () => {
  expect(readOdds([{ ...event, home_team: 'New Club' }], [['FBT', 'PAO']]).unknown).toEqual(['New Club']);
});

test('without odds it estimates from results so far, and says so', () => {
  const games = { 1: [['A', 'B', 100, 80], ['C', 'D', 80, 80]], 2: [['B', 'C', 75, 90], ['D', 'A', 70, 95]] } as any;
  const o: Record<string, Outlook> = estimate(games, 3, [['A', 'B']]);
  expect(o.A.win).toBeGreaterThan(0.6);
  expect(o.A).toMatchObject({ real: false, price: null });
});

test('a coach is worth more the bigger the expected win, and loses points as an underdog', () => {
  const at = (diff: number) => coachPoints({ win: 0, own: 80 + diff, opp: 80, price: null, real: true });
  expect(at(12)).toBeGreaterThan(at(5));
  expect(at(5)).toBeGreaterThan(0);
  expect(at(-10)).toBeLessThan(0);
});
