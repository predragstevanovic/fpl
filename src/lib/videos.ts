import type { Done, Video } from './types.ts';

const LONG = /GW\s*(\d+)\s+EXPERT Transfer Trends/i;
const SHORT = /GW\s*(\d+)\s+Expert Trends/i;

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'" };
const decode = (s: string) => s.replace(/&(amp|lt|gt|quot|apos|#39);/g, (_, e) => ENTITIES[e]);
const tag = (xml: string, name: string) => xml.match(new RegExp(`<${name}>([^<]*)</${name}>`))?.[1] ?? '';

/** Reads the channel's RSS feed and keeps only the "100 experts" videos. */
export function parseFeed(xml: string): Video[] {
  return xml.split('<entry>').slice(1).flatMap((entry): Video[] => {
    const title = decode(tag(entry, 'title'));
    const long = title.match(LONG);
    const match = long ?? title.match(SHORT);
    if (!match) return [];
    return [{
      id: tag(entry, 'yt:videoId'),
      title,
      publishedAt: tag(entry, 'published'),
      gw: Number(match[1]),
      kind: long ? 'long' : 'short',
    }];
  });
}

/** Picks the video that still needs an article: newest gameweek, long video first. */
export function selectVideo(videos: Video[], done: Done): Video | null {
  const newest = Math.max(...videos.map((v) => v.gw));
  const current = videos.filter((v) => v.gw === newest);
  const best = current.find((v) => v.kind === 'long') ?? current[0];
  if (!best) return null;
  if (!done || best.gw > done.gw) return best;
  return best.gw === done.gw && best.kind === 'long' && done.kind === 'short' ? best : null;
}
