import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { beforeAll, expect, test } from 'vitest';

beforeAll(() => {
  execSync('npx astro build', { stdio: 'pipe', env: { ...process.env, VERCEL_PROJECT_PRODUCTION_URL: 'example.test' } });
}, 120_000);

const page = (f: string) => readFileSync(`dist/${f}`, 'utf8');
const visible = (html: string) => html.replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('the GW17 article is readable without JavaScript', () => {
  const html = page('gw/2026-27/17/index.html');
  const text = visible(html);
  for (const s of ['N.Jackson', '37', '59%', 'Thiago', '44', 'Haaland', '76%', 'Raya', 'Video ne navodi podatke', 'subota 26.12. u 12:00']) {
    expect(text).toContain(s);
  }
  expect(html).toContain('https://www.youtube.com/watch?v=Mc2aNDVfKMU');
  expect(text).not.toMatch(/null|undefined|NaN/);
});

test('chips have their own section on the front page and next to the alternatives', () => {
  for (const f of ['index.html', 'alternative/index.html']) {
    const text = visible(page(f));
    const left = JSON.parse(page('latest.json')).chipAdvice.now.length > 0; // none once they are all played
    for (const s of ['Čipovi', left ? 'Kod eksperata' : 'Nemaš više čipova']) expect(text).toContain(s);
    expect(text).not.toMatch(/null|undefined|NaN/);
  }
});

test('the front page and archive are built', () => {
  expect(visible(page('index.html'))).toContain('Deadline');
  expect(page('arhiva/index.html')).toContain('/gw/2026-27/17/');
});

test('the app can follow new articles', () => {
  const feed = page('feed.xml');
  expect(feed).toContain('<guid isPermaLink="false">2026-27-gw17-long</guid>');
  expect(feed).toContain('<link>https://example.test/gw/2026-27/17/</link>');
  const latest = JSON.parse(page('latest.json'));
  expect(latest.url).toMatch(/^https:\/\/example\.test\/gw\//);
  expect(latest.recommended).toBeInstanceOf(Array);
  expect(latest.summary).toContain('Najviše dovode');
  expect(latest.positions.map((p: any) => p.position)).toEqual(['GK', 'DEF', 'MID', 'FWD']);
  expect(feed).toContain('Golmani:');
});

test('the comparison page has five alternatives for every position', () => {
  const html = page('alternative/index.html');
  const text = visible(html);
  for (const s of ['Golmani', 'Odbrana', 'Vezni red', 'Napad', 'Eksperti', 'Alternative']) expect(text).toContain(s);
  expect(html.match(/class="pick alt"/g)).toHaveLength(20);
  expect(text).toMatch(/\d% ownership/);
  expect(text).not.toMatch(/null|undefined|NaN/);
  expect(page('index.html')).toContain('href="/alternative/"');
  expect(JSON.parse(page('alternative.json')).positions).toHaveLength(4);
});
