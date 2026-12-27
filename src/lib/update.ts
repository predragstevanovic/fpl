import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { buildArticle, InvalidExtraction } from './article.ts';
import { confirm } from './confirm.ts';
import { GeminiUnavailable } from './gemini.ts';
import { toPlayers } from './players.ts';
import type { Article, Raw } from './types.ts';
import { parseFeed, selectVideo } from './videos.ts';

const MAX_ATTEMPTS = 8;
const PAUSE = 30 * 60 * 1000; // times the number of failed attempts
const URGENT = 8 * 60 * 60 * 1000;
const SEASON_BREAK = 45 * 24 * 60 * 60 * 1000;

export type Deps = {
  feed: () => Promise<string>;
  bootstrap: () => Promise<any>;
  read: (videoId: string, names: string[], reading: 0 | 1) => Promise<Raw>;
  now: () => Date;
  dir: string;
};

const save = (path: string, data: unknown) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`);
};

/** The article made from the most recently published video. */
export function newestArticle(dir: string): Article | null {
  const root = join(dir, 'articles');
  if (!existsSync(root)) return null;
  const articles = readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.json'))
    .map((f): Article => JSON.parse(readFileSync(join(root, f), 'utf8')));
  return articles.sort((a, b) => Date.parse(b.video.publishedAt) - Date.parse(a.video.publishedAt))[0] ?? null;
}

type State = { attempts: Record<string, { count: number; last: string }> };

/**
 * waiting: a service is down or the next attempt is not due; tried again on the next run.
 * rejected: the readings could not be trusted; counted as an attempt.
 */
export async function runUpdate(deps: Deps): Promise<'published' | 'nothing' | 'waiting' | 'rejected'> {
  const statePath = join(deps.dir, 'state.json');
  const state: State = existsSync(statePath) ? JSON.parse(readFileSync(statePath, 'utf8')) : { attempts: {} };

  const newest = newestArticle(deps.dir);
  // A video that could not be read is skipped, so the short can take over.
  const videos = parseFeed(await deps.feed()).filter((v) => (state.attempts[v.id]?.count ?? 0) < MAX_ATTEMPTS);
  // After a summer break the numbering restarts, so GW1 must not be compared with last season's GW38.
  const newSeason = newest
    ? videos.filter((v) => Date.parse(v.publishedAt) - Date.parse(newest.video.publishedAt) > SEASON_BREAK)
    : [];
  const video = newSeason.length
    ? selectVideo(newSeason, null)
    : selectVideo(videos, newest && { gw: newest.gw, kind: newest.video.kind });
  if (!video) return 'nothing';

  const now = deps.now();
  const tried = state.attempts[video.id];
  if (tried && now.getTime() - Date.parse(tried.last) < tried.count * PAUSE) return 'waiting';

  const bootstrap = await deps.bootstrap();
  const names = toPlayers(bootstrap).filter((p) => p.ownership >= 1).map((p) => p.name);
  const read = async (reading: 0 | 1) => buildArticle(await deps.read(video.id, names, reading), video, bootstrap, now);
  const results = await Promise.allSettled([read(0), read(1)]);
  const readings = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
  const errors = results.flatMap((r) => (r.status === 'rejected' ? [r.reason] : []));

  try {
    const invalid = errors.find((e) => !(e instanceof GeminiUnavailable));
    if (invalid) throw invalid;
    if (errors.length) console.warn('Gemini unavailable:', errors.map((e) => e.message).join(' | '));

    let article: Article;
    if (readings.length === 2) {
      article = confirm(readings[0], readings[1]);
    } else {
      const left = readings.length ? Date.parse(readings[0].deadline) - now.getTime() : Infinity;
      if (left > URGENT || left < 0) return 'waiting';
      // One reading in time beats two after the deadline. The page says so.
      article = { ...readings[0], unconfirmed: true, template: readings[0].template.map((t) => ({ ...t, percent: null })) };
    }
    if (article.unmatched.length) console.warn('Not in FPL, left out:', article.unmatched.join(', '));
    save(join(deps.dir, 'articles', article.season, `gw${article.gw}.json`), article);
    return 'published';
  } catch (e) {
    if (!(e instanceof InvalidExtraction)) throw e;
    console.error('Reading rejected:', e.message);
    save(statePath, { attempts: { ...state.attempts, [video.id]: { count: (tried?.count ?? 0) + 1, last: now.toISOString() } } });
    return 'rejected';
  }
}
