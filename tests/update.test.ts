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

const run = (read: () => any = good, xml = feed) => runUpdate({
  feed: async () => xml,
  bootstrap: async () => JSON.parse(file('fpl.json')),
  read: async (id) => { calls.push(id); return read(); },
  now: () => new Date('2026-12-24T10:00:00Z'),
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
  expect(await run(down)).toBe('retry-later');
  expect(existsSync(join(dir, 'state.json'))).toBe(false);
  expect(await run()).toBe('published');
});

test('gives up after six bad readings', async () => {
  const bad = () => ({ ...good(), gameweek: 3 });
  for (let i = 1; i <= 6; i++) {
    expect(await run(bad)).toBe('retry-later');
    expect(attempts()).toBe(i);
  }
  expect(await run(good)).toBe('gave-up');
  expect(calls).toHaveLength(6);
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

test('a figure the two readings disagree on is not published', async () => {
  await run(twice(() => {
    const r = good();
    r.template.find((t: any) => t.player === 'De Cuyper').ownershipPercent = 88;
    r.transfersOut[0].count = 31;
    r.captains[1].percent = 61;
    return r;
  }));
  const a = article();
  const of = (list: any[], name: string) => list.find((x) => x.player.name === name);
  expect(of(a.template, 'De Cuyper').percent).toBeNull();
  expect(of(a.template, 'Raya').percent).toBe(50);
  expect(of(a.out, 'N.Jackson')).toMatchObject({ count: null, percent: 59 });
  expect(of(a.captains, 'Thiago')).toBeUndefined();
  expect(of(a.in, 'Thiago').count).toBe(44);
});

test('without a second reading the article is out, but squad percentages are not', async () => {
  expect(await run(twice(() => { throw new GeminiUnavailable('503'); }))).toBe('published');
  expect(article().in[0].count).toBe(44);
  expect(article().template.every((t: any) => t.percent === null)).toBe(true);
});
