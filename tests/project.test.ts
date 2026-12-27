import { expect, test } from 'vitest';
import { project } from '../src/lib/project.ts';
import { boot, fixtures, lives } from './league.ts';

const next = (h: number, a: number, event = 7) => ({ event, team_h: h, team_a: a, team_h_difficulty: 3, team_a_difficulty: 3 });
const run = (extra: any[], change = {}) => {
  const list = project(boot(change), [...fixtures, ...extra], lives, 7);
  return (id: number) => list.find((p) => p.player.id === id)!;
};

test('an easier opponent means more expected goals and points', () => {
  const easy = run([next(1, 4), next(2, 3)])(14);
  const hard = run([next(1, 3), next(2, 4)])(14);
  expect(easy.xg).toBeGreaterThan(hard.xg * 1.3);
  expect(easy.points).toBeGreaterThan(hard.points);
});

test('a defender gains from a weak opponent attack', () => {
  const vsStrong = run([next(3, 1), next(2, 4)])(32);
  const vsWeak = run([next(3, 2), next(1, 4)])(32);
  expect(vsWeak.cleanSheet).toBeGreaterThan(vsStrong.cleanSheet);
  expect(vsWeak.points).toBeGreaterThan(vsStrong.points);
});

test('an injured player and a blank gameweek are worth nothing', () => {
  expect(run([next(1, 4)], { 14: { status: 'i', chance_of_playing_next_round: 0 } })(14).points).toBe(0);
  expect(run([next(1, 4)])(24).points).toBe(0);
});

test('a double gameweek counts both matches', () => {
  const one = run([next(1, 2)])(14);
  const two = run([next(1, 2), next(3, 1)])(14);
  expect(two.matches).toHaveLength(2);
  expect(two.points).toBeGreaterThan(one.points * 1.5);
});

test('never looks at the gameweek it is predicting', () => {
  const later = new Map(lives).set(7, lives.get(1)!.map((e) => ({ ...e, stats: { ...e.stats, expected_goals: '9' } })));
  const p = project(boot(), [...fixtures, next(1, 4)], later, 7).find((x) => x.player.id === 14)!;
  expect(p.points).toBe(run([next(1, 4)])(14).points);
});
