import type { APIRoute } from 'astro';
import { articles, path, videoUrl } from '../lib/content.ts';
import { headline, summary } from '../lib/format.ts';

export const GET: APIRoute = ({ site }) => {
  const a = articles[0];
  if (!a) return Response.json(null);
  const { deadlines, unmatched, video, ...rest } = a;
  return Response.json({
    id: `${a.season}-gw${a.gw}-${video.kind}`,
    title: headline(a),
    summary: summary(a),
    url: new URL(path(a), site).href,
    videoUrl: videoUrl(a),
    ...rest,
  });
};
