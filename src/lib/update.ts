import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { buildArticle, InvalidExtraction } from './article.ts';
import { confirm } from './confirm.ts';
import { GeminiUnavailable } from './gemini.ts';
import { toPlayers } from './players.ts';
import type { Article, Raw } from './types.ts';
import { parseFeed, selectVideo } from './videos.ts';

const MAX_ATTEMPTS = 6;
const SEASON_BREAK = 45 * 24 * 60 * 60 * 1000;

export type Deps = {
  feed: () => Promise<string>;
  bootstrap: () => Promise<any>;
  read: (videoId: string, names: string[]) => Promise<Raw>;
  now: () => Date;
  dir: string;
};

const save = (path: string, data: unknown) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`);
};

/** The article made from the most recently published video. */
function newestArticle(dir: string): Article | null {
  const root = join(dir, 'articles');
  if (!existsSync(root)) return null;
  const articles = readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.json'))
    .map((f): Article => JSON.parse(readFileSync(join(root, f), 'utf8')));
  return articles.sort((a, b) => Date.parse(b.video.publishedAt) - Date.parse(a.video.publishedAt))[0] ?? null;
}

export async function runUpdate(deps: Deps): Promise<'published' | 'nothing' | 'retry-later' | 'gave-up'> {
  const newest = newestArticle(deps.dir);
  const videos = parseFeed(await deps.feed());
  // After a summer break the numbering restarts, so GW1 must not be compared with last season's GW38.
  const newSeason = newest
    ? videos.filter((v) => Date.parse(v.publishedAt) - Date.parse(newest.video.publishedAt) > SEASON_BREAK)
    : [];
  const video = newSeason.length
    ? selectVideo(newSeason, null)
    : selectVideo(videos, newest && { gw: newest.gw, kind: newest.video.kind });
  if (!video) return 'nothing';

  const statePath = join(deps.dir, 'state.json');
  const state: { attempts: Record<string, number> } = existsSync(statePath)
    ? JSON.parse(readFileSync(statePath, 'utf8'))
    : { attempts: {} };
  const attempts = state.attempts[video.id] ?? 0;
  if (attempts >= MAX_ATTEMPTS) return 'gave-up';

  const bootstrap = await deps.bootstrap();
  const names = toPlayers(bootstrap).filter((p) => p.ownership >= 1).map((p) => p.name);
  const readArticle = async () => buildArticle(await deps.read(video.id, names), video, bootstrap, deps.now());
  try {
    const first = await readArticle();
    const second = await readArticle().catch((e) => {
      if (!(e instanceof GeminiUnavailable || e instanceof InvalidExtraction)) throw e;
      console.warn('No second reading:', e.message);
      return null;
    });
    const article = confirm(first, second);
    if (article.unmatched.length) console.warn('Not in FPL, left out:', article.unmatched.join(', '));
    save(join(deps.dir, 'articles', article.season, `gw${article.gw}.json`), article);
    return 'published';
  } catch (e) {
    if (e instanceof GeminiUnavailable) {
      console.error('Gemini unavailable:', e.message);
      return 'retry-later';
    }
    if (!(e instanceof InvalidExtraction)) throw e;
    console.error('Reading rejected:', e.message);
    save(statePath, { attempts: { ...state.attempts, [video.id]: attempts + 1 } });
    return 'retry-later';
  }
}
