import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fetchBootstrap, fetchFixtures, fetchLives, fetchUsedChips } from '../src/lib/fpl.ts';
import { buildPicks, isFresh } from '../src/lib/picks.ts';
import { newestArticle } from '../src/lib/update.ts';

const FILE = 'content/picks.json';
const article = newestArticle('content');
const old = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : null;
const now = new Date();

if (!article || isFresh(old, article, now)) {
  console.log('Picks: nothing to do');
} else {
  const [bootstrap, fixtures, used] = await Promise.all([fetchBootstrap(), fetchFixtures(), fetchUsedChips(process.env.FPL_ENTRY_ID)]);
  const picks = buildPicks(bootstrap, fixtures, await fetchLives(fixtures), article, now, used);
  if (picks) writeFileSync(FILE, `${JSON.stringify(picks, null, 2)}\n`);
  if (picks?.gw === article.gw) {
    const file = `content/articles/${article.season}/gw${article.gw}.json`;
    writeFileSync(file, `${JSON.stringify({ ...article, chipAdvice: picks.chips }, null, 2)}\n`);
  }
  console.log(picks ? `Picks: GW${picks.gw}` : 'Picks: season over');
}
