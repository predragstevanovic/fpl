import { expect, test } from 'vitest';
import type { Outlook } from '../src/fel/odds.ts';
import { form, project, type History } from '../src/fel/rate.ts';

const games = (n: number): History['games'] => Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, [['A', 'B', 80, 80]]]));
const steady = (n: number, v: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, v]));
const look = (own: number, win: number): Outlook => ({ own, opp: 80, win, price: null, real: true });
const player = { id: 1, club: 'A', pos: 'F' as const, chance: 1 };

test('form is the average of the games played, over the season, ten and five rounds', () => {
  const points = { ...steady(5, 10), ...Object.fromEntries([6, 7, 8, 9, 10, 11, 12].map((r) => [r, 20])) };
  expect(form(points, 12)).toEqual({ season: 15.8, last10: 17, last5: 20, games: 12 });
  expect(form({ 1: 10 }, 12)).toMatchObject({ season: 10, last10: null, last5: null });
});

test('odds move the forecast more than their own size', () => {
  const history: History = { games: games(10), points: { 1: steady(10, 20) } };
  const even = project(player, history, 11, look(80, 0.5));
  expect(project(player, history, 11, look(88, 0.5)) / even).toBeGreaterThan(1.1);
  expect(project(player, history, 11, look(80, 0.9))).toBeGreaterThan(even);
});

test('no game or an injury means zero', () => {
  const history: History = { games: games(10), points: { 1: steady(10, 20) } };
  expect(project(player, history, 11, null)).toBe(0);
  expect(project({ ...player, chance: 0 }, history, 11, look(80, 0.5))).toBe(0);
});

test('someone who stopped playing is worth less than someone who plays', () => {
  const history: History = { games: games(10), points: { 1: steady(10, 15), 2: steady(6, 15) } };
  const at = (id: number) => project({ ...player, id }, history, 11, look(80, 0.5));
  expect(at(2)).toBeLessThan(at(1) / 2);
});

test('a coach is rated by the odds alone', () => {
  const history: History = { games: games(10), points: { 1: steady(10, -10) } };
  expect(project({ ...player, pos: 'HC' }, history, 11, look(92, 0.85))).toBeGreaterThan(8);
});
