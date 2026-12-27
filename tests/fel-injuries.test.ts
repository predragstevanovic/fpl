import { expect, test } from 'vitest';
import { chance, freshReport } from '../src/fel/injuries.ts';

test('the worse of the two sources decides', () => {
  expect(chance(true, null)).toBe(0);
  expect(chance(false, { status: 'Out', note: '' })).toBe(0);
  expect(chance(false, { status: 'Doubtful', note: 'ankle' })).toBeLessThan(0.5);
  expect(chance(false, null)).toBe(1);
});

test('a healthy player the coach leaves out is not an injury', () => {
  expect(chance(false, { status: 'Uncertain', note: "DNP in Rounds 1-19 (coach's decision)" })).toBe(1);
  expect(chance(false, { status: 'Uncertain', note: 'DNP in Round 19 (undisclosed)' })).toBeLessThan(1);
});

test('a refused report falls back to the last good one, for a day at most', async () => {
  const now = Date.parse('2026-12-29T12:00:00Z');
  const last = { at: '2026-12-29T08:00:00Z', rows: [{ name: 'A', status: 'Out', note: 'knee' }] };
  const refused = async () => { throw new Error('403'); };
  expect(await freshReport(last, now, 2, refused)).toEqual({ report: last, problem: null });
  expect((await freshReport({ ...last, at: '2026-12-28T08:00:00Z' }, now, 2, refused)).problem).toMatch('403');
  const good = [{ name: 'B', status: 'Out', note: '' }];
  expect((await freshReport(last, now, 2, async () => good)).report).toEqual({ at: '2026-12-29T12:00:00.000Z', rows: good });
  expect((await freshReport(last, now, 6, async () => good)).report).toEqual(last); // not due yet
});
