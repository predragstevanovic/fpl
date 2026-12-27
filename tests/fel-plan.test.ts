import { expect, test } from 'vitest';
import { makePlan, type Card } from '../src/fel/plan.ts';

let id = 0;
const card = (pos: Card['pos'], price: number, points: number, extra: Partial<Card> = {}): Card => ({
  id: ++id, name: `P${id}`, pos, club: `T${id}`, price, points, day: 1, opponent: 'BAR', home: true, win: 0.7, real: true,
  games: 10, season: 10, last10: 11, last5: 12, chance: 1, popularity: 5, number: '7', jersey: 'j.png', color: '#fff', sphere: false, ...extra,
});
const squad = () => [...[10, 9, 8, 7].map((p) => card('G', 10, p)), ...[12, 11, 6].map((p) => card('F', 10, p)),
  card('F', 10, 0, { chance: 0 }), card('C', 10, 13), card('C', 10, 4), card('HC', 8, 6)];
const at = { round: 20, deadline: '2026-12-29T17:44:00.000Z', credits: 109.3, limit: 4 };

test('gives the app exactly the agreed shape', () => {
  const mine = squad();
  const star = card('F', 11, 15, { sphere: true });
  const { app } = makePlan({ ...at, squad: mine, bench: [mine[2].id], market: [...mine, star], ahead: [] });
  expect(Object.keys(app)).toEqual(['round', 'deadline', 'creditsLeft', 'team', 'moves']);
  expect(app).toMatchObject({ round: 20, deadline: '2026-12-29T17:44:00Z', creditsLeft: 1.3 });
  expect(app.team).toHaveLength(11);
  expect(app.team[2]).toEqual({ name: mine[2].name, pos: 'G', credits: 10, points: 8, bench: true });
  expect(app.moves).toEqual([{ out: mine[7].name, in: star.name, reason: expect.any(String) }]);
});

test('explains a trade by injury, then odds, then form, then the rest', () => {
  const mine = squad();
  const star = card('F', 11, 15, { sphere: true });
  const { reason } = makePlan({ ...at, squad: mine, bench: [], market: [...mine, star], ahead: [[mine[0].id], []] }).app.moves[0];
  const order = ['ne igra', '70%', 'forma', 'Basketball Sphere', 'ispred tebe'].map((w) => reason.indexOf(w));
  expect(order).toEqual([...order].sort((a, b) => a - b));
  expect(order).not.toContain(-1);
});

test('an estimate is never called odds', () => {
  const mine = squad();
  const star = card('F', 11, 15, { real: false });
  const { reason } = makePlan({ ...at, squad: mine, bench: [], market: [...mine, star], ahead: [] }).app.moves[0];
  expect(reason).not.toMatch(/kvot/);
});

test('one great game is not form: nobody with fewer than three games is suggested', () => {
  const mine = squad();
  const lucky = card('F', 9, 30, { games: 1 });
  expect(makePlan({ ...at, squad: mine, bench: [], market: [...mine, lucky], ahead: [] }).app.moves).toEqual([]);
});

test('says when a good player is sold only for the money', () => {
  const mine = squad();
  mine[7] = card('F', 10, 5);
  const [star, cheap] = [card('G', 16, 30), card('F', 5, 10)];
  const moves = makePlan({ ...at, squad: mine, bench: [], market: [...mine, star, cheap], ahead: [] }).app.moves;
  expect(moves.find((m) => m.in === cheap.name)!.reason).toMatch(/oslobađa \d+\.\d kredita/);
});
