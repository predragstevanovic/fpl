import type { APIRoute } from 'astro';
import { articles, path } from '../lib/content.ts';
import { formatDeadline, headline, positionSummary, summary } from '../lib/format.ts';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const GET: APIRoute = ({ site }) => {
  const items = articles.map((a) => {
    const url = new URL(path(a), site).href;
    return `<item><title>${esc(headline(a))}</title><link>${url}</link><guid isPermaLink="false">${a.season}-gw${a.gw}-${a.video.kind}</guid>` +
      `<pubDate>${new Date(a.createdAt).toUTCString()}</pubDate>` +
      `<description>${esc(`${summary(a)} ${positionSummary(a)} Deadline: ${formatDeadline(a.deadline)}.`)}</description></item>`;
  });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>FPL 100 eksperata</title>` +
    `<link>${site!.href}</link><description>Transferi 100 FPL eksperata za svako kolo</description><language>sr</language>` +
    `${items.join('')}</channel></rss>\n`;
  return new Response(xml, { headers: { 'content-type': 'application/rss+xml; charset=utf-8' } });
};
