import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { parseFeed, selectVideo } from '../src/lib/videos.ts';

const videos = parseFeed(readFileSync('tests/fixtures/feed.xml', 'utf8'));

test('keeps only the 100 experts videos', () => {
  expect(videos.map((v) => v.id)).toEqual(['8hTsPPexlQY', 'Mc2aNDVfKMU', 'eT8-_uRLJnk', 'V7HUmDmVhH8']);
  expect(videos.map((v) => v.kind)).toEqual(['short', 'long', 'short', 'long']);
  expect(videos.map((v) => v.gw)).toEqual([17, 17, 16, 16]);
  expect(videos[1].title).toContain('Trends & Best');
});

test('prefers the newest gameweek and its long video', () => {
  expect(selectVideo(videos, null)?.id).toBe('Mc2aNDVfKMU');
  expect(selectVideo(videos, { gw: 17, kind: 'short' })?.id).toBe('Mc2aNDVfKMU');
  expect(selectVideo(videos, { gw: 17, kind: 'long' })).toBeNull();
});

test('uses the short when there is no long video yet', () => {
  const noLong = videos.filter((v) => v.id !== 'Mc2aNDVfKMU');
  expect(selectVideo(noLong, { gw: 16, kind: 'long' })?.id).toBe('8hTsPPexlQY');
  expect(selectVideo(noLong, { gw: 17, kind: 'short' })).toBeNull();
});
