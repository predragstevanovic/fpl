import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { buildArticle } from '../src/lib/article.ts';
import { figure, formatDeadline, summary } from '../src/lib/format.ts';

const json = (f: string) => JSON.parse(readFileSync(`tests/fixtures/${f}`, 'utf8'));

test('shows deadlines in Serbian time, winter and summer', () => {
  expect(formatDeadline('2026-12-29T18:00:00Z')).toBe('utorak 29.12. u 19:00');
  expect(formatDeadline('2027-05-01T10:00:00Z')).toBe('subota 1.5. u 12:00');
});

test('a missing figure is a dash, a real zero is a zero', () => {
  expect(figure(null, '%')).toBe('–');
  expect(figure(0, '%')).toBe('0%');
  expect(figure(44)).toBe('44');
});

test('summarises only known figures', () => {
  const a = buildArticle(json('gw17.json'), { id: 'x', title: '', publishedAt: '2026-12-23T20:00:00Z', gw: 17, kind: 'long' }, json('fpl.json'), new Date());
  expect(summary(a)).toBe('Najviše dovode: Thiago (44), João Pedro (10), O.Dango (8). Najviše prodaju: N.Jackson (37), Tavernier (19), Evanilson (10). Kapiten: Haaland 76%.');
  a.in[0].count = null;
  expect(summary(a)).not.toContain('null');
});
