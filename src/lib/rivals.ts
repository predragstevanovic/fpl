export interface Mate { name: string; pos: 'GK' | 'DEF' | 'MID' | 'FWD'; club: string; price: number; points: number; bench: boolean; captain: boolean; jersey: string }
export interface Rival { id: number; name: string; position: number; total: number; last: number; me: boolean; value: number | null; bank: number | null }
export interface Rivals { gw: number; leagues: { id: number; name: string; teams: Rival[] }[]; squads: Record<number, Mate[]> }

const POS = ['GK', 'DEF', 'MID', 'FWD'] as const;
export interface Pick { element: number; position: number; multiplier: number; is_captain: boolean }

/** A squad with today's prices and this gameweek's points so far. */
export function squad(picks: Pick[], bootstrap: any): Mate[] {
  return picks.map((p) => {
    const e = bootstrap.elements.find((x: any) => x.id === p.element);
    return {
      name: e.web_name, pos: POS[e.element_type - 1], club: bootstrap.teams.find((t: any) => t.id === e.team).short_name,
      price: e.now_cost / 10, points: e.event_points * Math.max(1, p.multiplier), bench: p.position > 11, captain: p.is_captain,
      jersey: `https://fantasy.premierleague.com/dist/img/shirts/standard/shirt_${e.team_code}${e.element_type === 1 ? '_1' : ''}-110.png`,
    };
  });
}

export const smallLeagues = <T extends { league_type: string; rank_count: number }>(leagues: T[]) =>
  leagues.filter((l) => l.league_type === 'x' && l.rank_count > 1 && l.rank_count <= 50);
