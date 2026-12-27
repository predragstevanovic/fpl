import sealed from '../content/fel/private.json' with { type: 'json' };
import { headers, keyOf, send } from '../src/fel/reply.mjs';
import { open } from '../src/fel/seal.mjs';

/** The personal part, for whoever has the key: ?view=plan (default), league or lineup. */
export function GET(request) {
  const { query, key } = keyOf(request);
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
