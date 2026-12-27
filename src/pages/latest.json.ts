import type { APIRoute } from 'astro';
import { articles, path, picks, videoUrl } from '../lib/content.ts';
import { headline, leaders, positionSummary, summary } from '../lib/format.ts';

export const GET: APIRoute = ({ site }) => {
  const a = articles[0];
  if (!a) return Response.json(null);
  const { deadlines, unmatched, video, ...rest } = a;
  return Response.json({
    id: `${a.season}-gw${a.gw}-${video.kind}`,
    title: headline(a),
    summary: summary(a),
    positionSummary: positionSummary(a),
    positions: leaders(a).slice(1).map((s) => ({
      position: s.pos,
      label: s.label,
      in: s.in.map((m) => ({ name: m.player.name, count: m.count })),
      out: s.out.map((m) => ({ name: m.player.name, count: m.count })),
      mostOwned: s.owned.map((t) => ({ name: t.player.name, percent: t.percent })),
    })),
    url: new URL(path(a), site).href,
    videoUrl: videoUrl(a),
    ...rest,
    chipAdvice: picks?.chips ?? a.chipAdvice ?? null,
  });
};
