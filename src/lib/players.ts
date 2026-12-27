import type { Player, Pos } from './types.ts';

const POSITIONS: Record<number, Pos> = { 1: 'GK', 2: 'DEF', 3: 'MID', 4: 'FWD' };

export function toPlayers(bootstrap: any): Player[] {
  const clubs = new Map<number, string>(bootstrap.teams.map((t: any) => [t.id, t.short_name]));
  return bootstrap.elements
    .filter((e: any) => POSITIONS[e.element_type])
    .map((e: any): Player => ({
      id: e.id,
      name: e.web_name,
      club: clubs.get(e.team) ?? '',
      pos: POSITIONS[e.element_type],
      price: e.now_cost / 10,
      form: Number(e.form),
      points: e.total_points,
      ownership: Number(e.selected_by_percent),
      status: e.status,
      news: e.news ?? '',
    }));
}

const normalise = (s: string) =>
  s.replace(/ß/g, 'ss').replace(/[øØ]/g, 'o').normalize('NFD').toLowerCase().replace(/[^a-z]/g, '');

/** Exact name match only. A namesake wins only by position or clearly higher ownership. */
export function matchPlayer(raw: string, players: Player[], pos?: Pos): Player | null {
  const wanted = normalise(raw);
  if (!wanted) return null;
  let found = players.filter((p) => normalise(p.name) === wanted);
  if (found.length > 1 && pos) {
    const samePos = found.filter((p) => p.pos === pos);
    if (samePos.length) found = samePos;
  }
  const [first, second] = [...found].sort((a, b) => b.ownership - a.ownership);
  if (!first) return null;
  if (!second) return first;
  return first.ownership > 0 && first.ownership >= 3 * second.ownership ? first : null;
}
