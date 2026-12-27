import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { matchPlayer, toPlayers } from '../src/lib/players.ts';

const players = toPlayers(JSON.parse(readFileSync('tests/fixtures/fpl.json', 'utf8')));
const id = (raw: string, pos?: any) => matchPlayer(raw, players, pos)?.id ?? null;

test('matches names despite accents and spelling', () => {
  expect(id('Muharemovic')).toBe(334);
  expect(id('João Pedro')).toBe(165);
  expect(id('O.Dango')).toBe(95);
  expect(matchPlayer('Gross', players)?.name).toBe('Groß');
});

test('separates namesakes by position or clear ownership', () => {
  expect(id('Palmer')).toBe(154);
  expect(id('Palmer', 'GK')).toBe(301);
  const p = players.find((x) => x.id === 154)!;
  expect(matchPlayer('Palmer', [p, { ...p, id: 9999 }])).toBeNull();
});

test('a contradicting position means a misread', () => {
  expect(id('Haaland', 'GK')).toBeNull();
});

test('matches Turkish letters', () => {
  const p = players.find((x) => x.id === 154)!;
  expect(matchPlayer('F.Kadioglu', [{ ...p, name: 'F.Kadıoğlu' }])).not.toBeNull();
});

test('never guesses an unknown name', () => {
  expect(id('Gnoli')).toBeNull();
  expect(id('')).toBeNull();
});

test('takes position and price from FPL', () => {
  const p = matchPlayer('Raya', players)!;
  expect(p.pos).toBe('GK');
  expect(p.price).toBeGreaterThan(3);
  expect(p.price).toBeLessThan(10);
});
