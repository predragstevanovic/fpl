import { expect, test, vi } from 'vitest';
import { seal } from '../src/fel/seal.mjs';
import { smallLeagues, squad } from '../src/lib/rivals.ts';

const bootstrap = {
  teams: [{ code: 3, id: 1, short_name: 'ARS' }],
  elements: [{ id: 1, web_name: 'Raya', team: 1, team_code: 3, now_cost: 62, event_points: 6, element_type: 1 }, { id: 2, web_name: 'Saka', team: 1, team_code: 3, now_cost: 101, event_points: 9, element_type: 3 }],
};

test('shows a rival squad with live points: the captain doubled, the bench as scored', () => {
  const [keeper, captain, bench] = squad([
    { element: 1, position: 1, multiplier: 1, is_captain: false },
    { element: 2, position: 2, multiplier: 2, is_captain: true },
    { element: 2, position: 12, multiplier: 0, is_captain: false },
  ], bootstrap);
  expect(keeper).toMatchObject({ name: 'Raya', pos: 'GK', club: 'ARS', price: 6.2, points: 6, bench: false });
  expect(keeper.jersey).toMatch(/shirt_3_1-/); // goalkeepers wear their own shirt
  expect(captain).toMatchObject({ points: 18, captain: true });
  expect(captain.jersey).toMatch(/shirt_3-/);
  expect(bench).toMatchObject({ points: 9, bench: true });
});

test('keeps private leagues small enough to read', () => {
  const l = (id: number, league_type: string, rank_count: number) => ({ id, name: `L${id}`, league_type, rank_count });
  expect(smallLeagues([l(1, 's', 20), l(2, 'x', 21), l(3, 'x', 3623)]).map((x) => x.id)).toEqual([2]);
});

vi.mock('../content/rivals.json', () => ({
  default: seal({ gw: 17, leagues: [{ name: 'liga', teams: [{ id: 5, value: 104.2 }] }], squads: { 5: [{ name: 'Raya' }] } }, 'k'),
}));
test('the league needs the key, and one team is read by its id', async () => {
  const { GET } = await import('../api/fpl.mjs');
  const ask = (q: string) => GET(new Request(`https://x.test/api/fpl${q}`));
  expect(ask('').status).toBe(401);
  const all = await ask('?key=k').json();
  expect(all).toMatchObject({ gw: 17, leagues: [{ teams: [{ value: 104.2 }] }] });
  expect(all.squads).toBeUndefined();
  expect(await ask('?key=k&team=5').json()).toEqual([{ name: 'Raya' }]);
  expect(ask('?key=k&team=6').status).toBe(404);
});
