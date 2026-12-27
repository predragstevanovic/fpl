import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { parseReport } from '../src/fel/injuries.ts';
import { finder } from '../src/fel/names.ts';
import { parsePicks } from '../src/fel/sphere.ts';

const file = (f: string) => readFileSync(`tests/fixtures/${f}`, 'utf8');

test('reads every injury with its status and note', () => {
  const report = parseReport(file('fel-injuries.html'));
  const by = (n: string) => report.find((r) => r.name === n);
  expect(by('Isaia Cordinier')).toMatchObject({ status: 'Out', note: 'Out indefinitely (rehab after surgery)' });
  expect(by('Leandro Bolmaro')).toMatchObject({ status: 'Doubtful', note: 'Carried off the court in Round 19 after scary fall' });
  expect(report).toHaveLength(5);
});

test('a changed page is an error, not an empty injury list', () => {
  expect(() => parseReport('<html><p>New design</p></html>')).toThrow();
});

test('reads the picks of the asked round only', () => {
  const a = parsePicks(file('fel-feed.xml'), 19)!;
  expect(a.url).toBe('https://example.test/r19/');
  expect(a.picks.map((p) => [p.pos, p.name])).toEqual([['G', 'T.J. Shorts'], ['F', 'Sasha Vezenkov'], ['C', 'Moses Wright'], ['HC', 'Ibon Navarro']]);
  expect(a.picks[0].text).toBe('About T.J. Shorts.');
  expect(parsePicks(file('fel-feed.xml'), 20)).toBeNull();
});

test('finds players however the source spells them', () => {
  const find = finder([
    { id: 1, name: 'TJ Shorts' }, { id: 2, name: 'Dario Šarić' }, { id: 3, name: 'Dorukhan Karutasu' },
    { id: 4, name: 'Chris Jones' }, { id: 5, name: 'Carlik Jones' }, { id: 6, name: 'Talen Horton-Tucker' },
  ]);
  expect(find('T.J. Shorts')?.id).toBe(1);
  expect(find('Dario Saric')?.id).toBe(2);
  expect(find('D. Karutasu')?.id).toBe(3);
  expect(find('Talen Horton Tucker')?.id).toBe(6);
  expect(find('C. Jones')).toBeNull(); // two players fit
  expect(find('Mike Jones')).toBeNull();
});
