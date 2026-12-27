import sealed from '../content/rivals.json' with { type: 'json' };
import { open } from '../src/fel/seal.mjs';
import { headers, keyOf, send } from '../src/fel/reply.mjs';

/** The user's FPL leagues with every team's value; ?team=ID gives one squad. */
export function GET(request) {
  const { query, key } = keyOf(request);
  const data = open(sealed, key);
  if (!data) return send({ error: 'Pogrešan ključ' }, 401);
  const team = query.get('team');
  if (team) return data.squads[team] ? send(data.squads[team]) : send({ error: 'Nema tog tima' }, 404);
  return send({ gw: data.gw, leagues: data.leagues });
}
export const OPTIONS = () => new Response(null, { status: 204, headers });
