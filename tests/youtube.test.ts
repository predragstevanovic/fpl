import { expect, test } from 'vitest';
import { parseFeed } from '../src/lib/videos.ts';
import { fetchFeed, pageVideos } from '../src/lib/youtube.ts';

const NOW = new Date('2026-12-28T10:00:00Z');
const lockup = (id: string, title: string, age: string) => ({ lockupViewModel: { contentId: id, metadata: { lockupMetadataViewModel: {
  title: { content: title },
  metadata: { contentMetadataViewModel: { metadataRows: [{ metadataParts: [{ text: { content: '4K' } }, { text: { content: 'short form' }, accessibilityLabel: age }] }] } },
} } } });
const page = `<script>var ytInitialData = ${JSON.stringify({ a: [
  lockup('one', 'FPL GW18 TRANSFER TIPS!', '1 hour ago'),
  lockup('two', 'FPL GW18 EXPERT Transfer Trends & Free Hit Team! 100 Experts', '3 hours ago'),
  lockup('three', 'FPL GW17 EXPERT Transfer Trends & Best Captain!', '4 days ago'),
  lockup('soon', 'FPL GW19 EXPERT Transfer Trends', 'Premieres tomorrow'),
] })};</script>`;
const down = () => { throw new Error('503'); };

test('asks again when YouTube fails for a moment', async () => {
  let asked = 0;
  const pauses: number[] = [];
  const get = async () => (++asked < 3 ? down() : '<feed/>');
  expect(await fetchFeed(get, async (ms) => { pauses.push(ms); })).toBe('<feed/>');
  expect(pauses).toEqual([60_000, 60_000]);
});

test('reads the channel page when RSS stays down', async () => {
  const urls: string[] = [];
  const get = async (url: string) => {
    urls.push(url);
    return url.includes('/feeds/') ? down() : page;
  };
  const videos = parseFeed(await fetchFeed(get, async () => {}, NOW));
  expect(urls.filter((u) => u.includes('/feeds/'))).toHaveLength(4);
  expect(videos.map((v) => [v.id, v.gw, v.kind])).toEqual([['two', 18, 'long'], ['three', 17, 'long']]);
  expect(videos[0].title).toContain('Trends & Free Hit');
  expect(videos[0].publishedAt).toBe('2026-12-28T07:00:00.000Z');
});

test('fails when the page has no videos, so the problem is seen', async () => {
  const get = async (url: string) => (url.includes('/feeds/') ? down() : '<html>consent</html>');
  await expect(fetchFeed(get, async () => {})).rejects.toThrow('No videos');
  expect(pageVideos('', NOW)).toEqual([]);
});
