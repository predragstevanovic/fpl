import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { buildArticle } from '../src/lib/article.ts';
import { figure, formatDeadline, leaders, positionSummary, summary } from '../src/lib/format.ts';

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

test('lists the leaders overall and for every position', () => {
  const a = buildArticle(json('gw17.json'), { id: 'x', title: '', publishedAt: '2026-12-23T20:00:00Z', gw: 17, kind: 'long' }, json('fpl.json'), new Date());
  const names = (l: any[]) => l.map((m) => m.player.name);
  const board = leaders(a);
  expect(board.map((s) => s.label)).toEqual(['Ukupno', 'Golmani', 'Odbrana', 'Vezni red', 'Napad']);
  expect(names(board[0].in)).toEqual(['Thiago', 'João Pedro', 'O.Dango']);
  expect(names(board[1].in)).toEqual([]);
  expect(names(board[1].owned)).toEqual(['Raya', 'Kinsky']);
  expect(names(board[2].in)).toEqual(['Jacquet', 'Gabriel', 'Ajer']);
  expect(names(board[3].out)).toEqual(['Tavernier', 'Manzambi']);
  expect(names(board[4].out)).toEqual(['N.Jackson', 'Evanilson', 'Isak']);
  expect(positionSummary(a)).toContain('Golmani: video ne navodi transfere, najčešći su Raya 50%, Kinsky 47%.');
  expect(positionSummary(a)).toContain('Vezni red: dovode O.Dango (8), Rogers (6), Wirtz (3); prodaju Tavernier (19), Manzambi (3).');
});
