import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { open, seal } from '../src/fel/seal.mjs';
import { fetchBootstrap } from '../src/lib/fpl.ts';
import { smallLeagues, squad, type Pick, type Rivals } from '../src/lib/rivals.ts';

// The user's FPL mini-leagues with every team's value. The repository is public, so the file is sealed.
const { FPL_ENTRY_ID: me, FEL_KEY: key } = process.env;
if (!me || !key) throw new Error('FPL_ENTRY_ID and FEL_KEY are needed');
const FILE = 'content/rivals.json';
type Stored = Rivals & { entries: Record<number, { value: number; bank: number; picks: Pick[] }> };

/** Addresses hold team ids, so errors name only the kind of request. */
async function get(path: string, kind: string): Promise<any> {
  for (let i = 0; ; i++) {
    const r = await fetch(`https://fantasy.premierleague.com/api/${path}`, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
    if (r?.ok) return r.json();
    if (r?.status === 404) return null;
    if (i === 3) throw new Error(`FPL ${kind}: ${r?.status ?? 'no answer'}`);
    await new Promise((resolve) => setTimeout(resolve, 1500 * (i + 1)));
  }
}

const past: Stored | null = existsSync(FILE) ? open(JSON.parse(readFileSync(FILE, 'utf8')), key) : null;
const [bootstrap, entry] = [await fetchBootstrap(), await get(`entry/${me}/`, 'team')];
const gw: number = entry.current_event;
if (!gw) { console.log('Rivals: the season has not started'); process.exit(); }

const leagues: Rivals['leagues'] = [];
for (const l of smallLeagues<any>(entry.leagues.classic)) {
  const table = await get(`leagues-classic/${l.id}/standings/`, 'league');
  leagues.push({ id: l.id, name: l.name, teams: (table?.standings.results ?? []).map((t: any) => ({
    id: t.entry, name: t.entry_name, position: t.rank, total: t.total, last: t.event_total, me: String(t.entry) === me, value: null, bank: null,
  })) });
}

// Squads and values are fixed at the deadline, so each team is read once a gameweek.
const entries: Stored['entries'] = past?.gw === gw ? { ...past.entries } : {};
const missing = [...new Set(leagues.flatMap((l) => l.teams.map((t) => t.id)))].filter((id) => !entries[id]);
for (let i = 0; i < missing.length; i += 4) {
  await Promise.all(missing.slice(i, i + 4).map(async (id) => {
    const p = await get(`entry/${id}/event/${gw}/picks/`, 'squad');
    if (p) entries[id] = {
      value: p.entry_history.value / 10, bank: p.entry_history.bank / 10,
      picks: p.picks.map(({ element, position, multiplier, is_captain }: Pick) => ({ element, position, multiplier, is_captain })),
    };
  }));
}
for (const t of leagues.flatMap((l) => l.teams)) if (entries[t.id]) ({ value: t.value, bank: t.bank } = entries[t.id]);
const next: Stored = { gw, leagues, entries, squads: Object.fromEntries(Object.entries(entries).map(([id, e]) => [id, squad(e.picks, bootstrap)])) };
if (JSON.stringify(next) !== JSON.stringify(past)) writeFileSync(FILE, `${JSON.stringify(seal(next, key))}\n`);
console.log(`Rivals: GW${gw}, ${leagues.length} leagues, ${Object.keys(entries).length} teams`);
