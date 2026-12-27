import { expect, test, vi } from 'vitest';
import { seal } from '../src/fel/seal.mjs';

vi.mock('../content/fel/private.json', () => ({
  default: seal({ plan: { app: { round: 20, moves: [] }, lineup: { captain: 'X' }, alerts: [] }, league: { round: 19, teams: [{ name: 'rival' }] } }, 'k'),
}));
const { GET } = await import('../api/fel.mjs');
const ask = (query: string, key?: string) => GET(new Request(`https://x.test/api/fel${query}`, key ? { headers: { authorization: `Bearer ${key}` } } : {}));

test('without the right key nothing personal comes out', async () => {
  for (const r of [ask(''), ask('?view=league', 'bad'), ask('?key=bad')]) {
    expect(r.status).toBe(401);
    expect(await r.text()).not.toContain('rival');
  }
});

test('the app gets the plan by default and the league with every team', async () => {
  expect(await ask('', 'k').json()).toEqual({ round: 20, moves: [] });
  expect(await ask('?key=k&view=league').json()).toMatchObject({ teams: [{ name: 'rival' }] });
  expect(ask('', 'k').headers.get('access-control-allow-origin')).toBe('*');
});
