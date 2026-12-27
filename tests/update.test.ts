import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, expect, test } from 'vitest';
import { GeminiUnavailable } from '../src/lib/gemini.ts';
import { runUpdate } from '../src/lib/update.ts';

const file = (f: string) => readFileSync(`tests/fixtures/${f}`, 'utf8');
const feed = file('feed.xml');
const good = () => JSON.parse(file('gw17.json'));
const withoutLong = feed.replace('GW17 EXPERT Transfer Trends', 'GW17 something else');

let dir: string;
let calls: string[];
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'fpl-')); calls = []; });

const run = (read: () => any = good, xml = feed, now = new Date('2026-12-24T10:00:00Z')) => runUpdate({
  feed: async () => xml,
  bootstrap: async () => JSON.parse(file('fpl.json')),
  read: async (id) => { calls.push(id); return read(); },
  now: () => now,
  dir,
});
const article = () => JSON.parse(readFileSync(join(dir, 'articles/2026-27/gw17.json'), 'utf8'));
const attempts = () => JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8')).attempts['Mc2aNDVfKMU'];

test('publishes once and then stays quiet', async () => {
  expect(await run()).toBe('published');
  expect(article().out[0].player.name).toBe('N.Jackson');
  expect(await run()).toBe('nothing');
  expect(calls).toEqual(['Mc2aNDVfKMU', 'Mc2aNDVfKMU']); // read twice, once per run
});

test('an unavailable service does not use up attempts', async () => {
  const down = () => { throw new GeminiUnavailable('503'); };
  expect(await run(down)).toBe('waiting');
  expect(existsSync(join(dir, 'state.json'))).toBe(false);
  expect(await run()).toBe('published');
});

test('a bad reading is retried later and later, then the short takes over', async () => {
  const bad = () => ({ ...good(), gameweek: 3 });
  let clock = Date.parse('2026-12-24T10:00:00Z');
  const at = (read: () => any) => run(read, feed, new Date(clock));
  expect(await at(bad)).toBe('rejected');
  expect(attempts().count).toBe(1);
  clock += 15 * 60_000;
  expect(await at(good)).toBe('waiting'); // first pause is 30 minutes
  for (let n = 2; n <= 8; n++) {
    clock += 5 * 60 * 60_000;
    expect(await at(bad)).toBe('rejected');
  }
  expect(calls).toHaveLength(16); // two readings each
  clock += 5 * 60 * 60_000;
  await at(good);
  expect(article().video.kind).toBe('short');
  expect(await at(good)).toBe('nothing');
});

test('the long video replaces the article made from the short', async () => {
  expect(await run(good, withoutLong)).toBe('published');
  expect(article().video.kind).toBe('short');
  expect(await run()).toBe('published');
  expect(article().video.kind).toBe('long');
});

test('GW1 of a new season is published after last season\'s GW38', async () => {
  await run();
  const path = join(dir, 'articles/2026-27/gw17.json');
  const old = article();
  old.gw = 38;
  old.video.gw = 38;
  old.video.publishedAt = '2026-05-20T10:00:00Z';
  writeFileSync(path, JSON.stringify(old));
  expect(await run()).toBe('published');
  expect(article().gw).toBe(17);
});

const twice = (second: () => any) => () => (calls.length === 1 ? good() : second());

test('only what both readings agree on is published', async () => {
  const invented = { player: 'Ajer', count: 4, expertOwnershipAfterPercent: 16 };
  expect(await run(twice(() => {
    const r = good();
    r.template.find((t: any) => t.player === 'De Cuyper').ownershipPercent = 88;
    r.transfersIn = r.transfersIn.filter((t: any) => t.player !== invented.player);
    r.transfersOut.find((t: any) => t.player === 'Konsa').count = null;
    r.captains[3].percent = 9;
    r.recommended = r.recommended.filter((t: any) => t.in !== 'Ajer');
    return r;
  }))).toBe('published');
  const a = article();
  const of = (list: any[], name: string) => list.find((x) => x.player.name === name);
  expect(of(a.template, 'De Cuyper').percent).toBeNull();
  expect(of(a.template, 'Raya').percent).toBe(50);
  expect(of(a.in, 'Ajer')).toBeUndefined();
  expect(of(a.out, 'Konsa')).toMatchObject({ count: null, percent: 25 });
  expect(of(a.captains, 'Palmer')).toBeUndefined();
  expect(a.recommended.some((r: any) => r.in.name === 'Ajer')).toBe(false);
  expect(of(a.in, 'Thiago').count).toBe(44);
});

test('a disagreement about a leading transfer or the captain rejects the article', async () => {
  expect(await run(twice(() => { const r = good(); r.transfersIn[0].count = 41; return r; }))).toBe('rejected');
  calls = [];
  const later = new Date('2026-12-24T12:00:00Z');
  expect(await run(twice(() => { const r = good(); r.captains[0].percent = 67; return r; }), feed, later)).toBe('rejected');
  expect(existsSync(join(dir, 'articles'))).toBe(false);
});

test('without a second reading it waits, unless the deadline is close', async () => {
  const down = () => { throw new GeminiUnavailable('503'); };
  expect(await run(twice(down))).toBe('waiting');
  expect(existsSync(join(dir, 'articles'))).toBe(false);
  calls = [];
  expect(await run(twice(down), feed, new Date('2026-12-26T06:00:00Z'))).toBe('published');
  expect(article().unconfirmed).toBe(true);
  expect(article().template.every((t: any) => t.percent === null)).toBe(true);
});
