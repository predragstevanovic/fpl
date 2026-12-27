import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { buildArticle, InvalidExtraction } from '../src/lib/article.ts';
import { confirm } from '../src/lib/confirm.ts';
import type { Raw, Video } from '../src/lib/types.ts';

const json = (f: string) => JSON.parse(readFileSync(`tests/fixtures/${f}`, 'utf8'));
const boot = json('fpl.json');
const raw = (): Raw => json('gw17.json');
const video: Video = { id: 'Mc2aNDVfKMU', title: 't', publishedAt: '2026-12-23T20:27:16+00:00', gw: 17, kind: 'long' };
const now = new Date('2026-12-23T21:00:00Z');
const build = (r: Raw, v = video) => buildArticle(r, v, boot, now);

test('builds the GW17 article with the known figures', () => {
  const a = build(raw());
  const row = (list: any[], name: string) => list.find((m) => m.player.name === name);
  expect(a).toMatchObject({ season: '2026-27', gw: 17, late: false, deadline: '2026-12-26T11:00:00Z' });
  expect(row(a.out, 'N.Jackson')).toMatchObject({ count: 37, percent: 59 });
  expect(row(a.out, 'Tavernier').count).toBe(19);
  expect(row(a.out, 'Evanilson').count).toBe(10);
  expect(a.in.slice(0, 3).map((m) => [m.player.name, m.count])).toEqual([['Thiago', 44], ['João Pedro', 10], ['O.Dango', 8]]);
  expect(row(a.in, 'Thiago').percent).toBe(53);
  expect(row(a.in, 'Rogers').count).toBe(6);
  expect(a.captains.slice(0, 3).map((c) => [c.player.name, c.percent])).toEqual([['Haaland', 76], ['Thiago', 16], ['B.Fernandes', 3]]);
  expect(a.recommended[0]).toMatchObject({ out: { name: 'N.Jackson' }, in: { name: 'Thiago' }, priority: 'HIGH' });
  expect(a.unmatched).toEqual(['Gnoli']);
  expect(a.deadlines).toContainEqual({ gw: 18, at: '2026-12-29T18:00:00Z' });
});

test('rejects figures from another gameweek', () => {
  expect(() => build({ ...raw(), gameweek: 16 })).toThrow(InvalidExtraction);
});

test('rejects a nearly empty reading, but accepts less from a short', () => {
  const r = raw();
  const thin = { ...r, transfersIn: r.transfersIn.slice(0, 2), transfersOut: r.transfersOut.slice(0, 2) };
  expect(() => build(thin)).toThrow(InvalidExtraction);
  expect(build(thin, { ...video, kind: 'short' }).in).toHaveLength(2);
});

test('drops impossible figures', () => {
  const r = raw();
  r.transfersOut[0].count = 140;
  r.transfersOut[1].percentOfOwnersSelling = -5;
  r.transfersOut[2].count = 28; // Evanilson had 27 owners
  r.transfersOut[3].count = 6; // Isak: 6 of 26 owners is 23%, not 27%
  r.transfersIn[1] = { player: 'João Pedro', count: null, expertOwnershipAfterPercent: 400 };
  const a = build(r);
  const out = (n: string) => a.out.find((m) => m.player.name === n);
  expect(out('N.Jackson')).toMatchObject({ count: null, percent: 59 });
  expect(out('Tavernier')).toMatchObject({ count: 19, percent: null });
  expect(out('Evanilson')).toMatchObject({ count: null, percent: 37 });
  expect(out('Isak')).toBeUndefined();
  expect(a.in.find((m) => m.player.name === 'João Pedro')).toBeUndefined();
});

test('rejects a reading whose biggest transfer is an unknown player', () => {
  const r = raw();
  r.transfersIn[0].player = 'Tiagu';
  expect(() => build(r)).toThrow(InvalidExtraction);
});

test('puts the highest priority first', () => {
  const r = raw();
  r.recommended.reverse();
  expect(build(r).recommended[0].priority).toBe('HIGH');
});

test('marks an article made after the deadline', () => {
  expect(buildArticle(raw(), video, boot, new Date('2026-12-26T12:00:00Z')).late).toBe(true);
});

test('keeps chip plans that name a gameweek still to come', () => {
  const plan = { chip: 'Triple Captain', gameweek: 19, player: 'Haaland', percent: 41 };
  const a = build({ ...raw(), chipPlans: [plan, { ...plan, gameweek: null }, { ...plan, gameweek: 12 }, { ...plan, gameweek: 60 }] });
  expect(a.chipPlans).toHaveLength(1);
  expect(a.chipPlans![0]).toMatchObject({ chip: 'Triple Captain', gw: 19, player: { name: 'Haaland' }, percent: 41 });
  expect(build(raw()).chipPlans).toEqual([]);
});

test('a chip plan is published only when both readings name the same chip, gameweek and player', () => {
  const plan = { chip: 'Triple Captain', gameweek: 19, player: 'Haaland', percent: 41 };
  const read = (p: object) => build({ ...raw(), chipPlans: [{ ...plan, ...p }] });
  expect(confirm(read({}), read({})).chipPlans).toHaveLength(1);
  expect(confirm(read({}), read({ gameweek: 18 })).chipPlans).toEqual([]);
  expect(confirm(read({}), read({ player: 'Thiago' })).chipPlans).toEqual([]);
  expect(confirm(read({}), read({ percent: 14 })).chipPlans![0].percent).toBeNull();
});
