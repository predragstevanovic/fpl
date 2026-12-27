import { expect, test } from 'vitest';
import { chance } from '../src/fel/injuries.ts';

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
