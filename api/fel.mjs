import sealed from '../content/fel/private.json' with { type: 'json' };
import { open } from '../src/fel/seal.mjs';

const headers = {
  'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization',
  'cache-control': 'no-store', 'x-robots-tag': 'noindex',
};
const send = (data, status = 200) => Response.json(data, { status, headers });

/** The personal part, for whoever has the key: ?view=plan (default), league or lineup. */
export function GET(request) {
  const query = new URL(request.url, 'http://localhost').searchParams;
  const key = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? query.get('key') ?? '';
  const data = open(sealed, key);
  if (!data) return send({ error: 'Pogrešan ključ' }, 401);
  switch (query.get('view') ?? 'plan') {
    case 'plan': return send(data.plan?.app ?? null);
    case 'lineup': return send(data.plan && { ...data.plan.lineup, alerts: data.plan.alerts });
    case 'league': return send(data.league);
    default: return send({ error: 'Nepoznat view' }, 400);
  }
}
export const OPTIONS = () => new Response(null, { status: 204, headers });
