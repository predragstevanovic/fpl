import { plain } from './html.ts';
import type { Pos } from './team.ts';

export interface SpherePick { pos: Pos; name: string; text: string }
export interface SphereArticle { url: string; published: string; picks: SpherePick[] }

const SECTIONS: [RegExp, Pos][] = [[/^guards/i, 'G'], [/^forwards/i, 'F'], [/^cent(er|re)s/i, 'C'], [/coach/i, 'HC']];

/** Basketball Sphere's picks for one round from its RSS feed; null until they publish it. */
export function parsePicks(feed: string, round: number): SphereArticle | null {
  for (const [, item] of feed.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const tag = (name: string) => item.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`))?.[1].replace(/^<!\[CDATA\[|\]\]>$/g, '') ?? '';
    if (!new RegExp(`\\bRound ${round} Tips`, 'i').test(plain(tag('title')))) continue;
    const picks: SpherePick[] = [];
    let pos: Pos | undefined;
    for (const [, kind, html] of tag('content:encoded').matchAll(/<(h[1-6]|li|p)\b[^>]*>([\s\S]*?)<\/\1>/g)) {
      const text = plain(html);
      if (kind[0] === 'h') pos = SECTIONS.find(([r]) => r.test(text))?.[1];
      else if (pos && kind === 'li' && /credits/i.test(text)) picks.push({ pos, name: text.split(/\s+[–—-]\s*/)[0], text: '' });
      else if (kind === 'p' && picks.length && pos && !/^Best options/i.test(text)) {
        const last = picks[picks.length - 1];
        last.text = `${last.text} ${text}`.trim();
      }
    }
    if (!picks.length) throw new Error(`No picks found in the round ${round} article`);
    return { url: tag('link').trim(), published: new Date(tag('pubDate')).toISOString(), picks };
  }
  return null;
}
