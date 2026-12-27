import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fetchBootstrap, fetchFixtures, fetchLives } from '../src/lib/fpl.ts';
import { buildPicks, isFresh } from '../src/lib/picks.ts';
import { newestArticle } from '../src/lib/update.ts';

const FILE = 'content/picks.json';
const article = newestArticle('content');
const old = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : null;
const now = new Date();

if (!article || isFresh(old, article, now)) {
  console.log('Picks: nothing to do');
} else {
  const [bootstrap, fixtures] = await Promise.all([fetchBootstrap(), fetchFixtures()]);
  const picks = buildPicks(bootstrap, fixtures, await fetchLives(fixtures), article, now);
  if (picks) writeFileSync(FILE, `${JSON.stringify(picks, null, 2)}\n`);
  console.log(picks ? `Picks: GW${picks.gw}` : 'Picks: season over');
}
