export type Pos = 'G' | 'F' | 'C' | 'HC';
export interface Rated { id: number; name: string; pos: Pos; club: string; price: number; points: number; day: number }
export interface Move { out: Rated; in: Rated }

const FORMATIONS = [[1, 2, 2], [1, 3, 1], [2, 1, 2], [2, 2, 1], [3, 1, 1]];
const SAME_CLUB = 6;
const MIN_GAIN = 0.3; // points a trade must add

/** The official limit for the round. The game sends null when trades are unlimited: all eleven may change. */
export function tradeLimit(team: { max_num_trades_per_matchday: number | null; trades: number }) {
  const allowed = team.max_num_trades_per_matchday ?? 11;
  return { allowed, left: allowed >= 11 ? 11 : Math.max(0, allowed - team.trades) };
}

/** What a team costs at today's prices. */
export function teamValue(team: { name: string; club: string; credits: number }[], market: { name: string; club: string; price: number }[]): number {
  const now = (p: { name: string; club: string; credits: number }) => market.find((m) => m.name === p.name && m.club === p.club)?.price ?? p.credits;
  return Math.round(team.reduce((s, p) => s + now(p), 0) * 10) / 10;
}

/** The best five, sixth man and captain. The bench counts half and the captain twice. */
export function lineup(squad: Rated[]) {
  const sorted = [...squad].sort((a, b) => b.points - a.points);
  const by = (pos: Pos) => sorted.filter((p) => p.pos === pos);
  const [g, f, c, coaches] = [by('G'), by('F'), by('C'), by('HC')];
  const players = sorted.filter((p) => p.pos !== 'HC');
  const all = players.reduce((s, p) => s + p.points, 0);
  let best: { starters: Rated[]; sixth: Rated; total: number } | undefined;
  for (const [ng, nf, nc] of FORMATIONS) {
    const starters = [...g.slice(0, ng), ...f.slice(0, nf), ...c.slice(0, nc)];
    if (starters.length < 5) continue;
    const sixth = players.find((p) => !starters.includes(p))!;
    let five = 0;
    let captain = -Infinity;
    for (const p of starters) { five += p.points; captain = Math.max(captain, p.points); }
    const total = (all + five + sixth.points) / 2 + captain + (coaches[0]?.points ?? 0);
    if (!best || total > best.total) best = { starters, sixth, total };
  }
  if (!best) throw new Error('No formation fits this squad');
  const { starters, sixth, total } = best;
  return {
    starters, sixth, total, coach: coaches[0],
    captain: starters.reduce((a, b) => (b.points > a.points ? b : a)),
    bench: players.filter((p) => p !== sixth && !starters.includes(p)),
  };
}

/** The trades that add the most points without breaking the budget or the club limit. */
export function bestMoves(squad: Rated[], market: Rated[], money: number, limit: number): Move[] {
  const owned = new Set(squad.map((p) => p.id));
  const free = market.filter((p) => !owned.has(p.id));
  // Someone with three better and no dearer players in the same position is never needed.
  const useful = free.filter((p) => free.filter((q) => q.pos === p.pos && q.points > p.points && q.price <= p.price).length < 3);

  interface State { squad: Rated[]; moves: Move[]; money: number; total: number }
  let states: State[] = [{ squad, moves: [], money, total: lineup(squad).total }];
  for (let slot = 0; slot < squad.length; slot++) {
    const groups = new Map<string, State[]>();
    const add = (s: State) => {
      const key = `${s.moves.length}:${Math.round(s.money)}`;
      const group = groups.get(key);
      if (group) group.push(s); else groups.set(key, [s]);
    };
    for (const s of states) {
      add(s);
      if (s.moves.length === limit) continue;
      const out = squad[slot];
      for (const p of useful) {
        if (p.pos !== out.pos || s.squad.includes(p)) continue;
        const left = s.money + out.price - p.price;
        if (left < -15) continue; // a later sale has to pay for this
        const next = s.squad.with(slot, p);
        add({ squad: next, moves: [...s.moves, { out, in: p }], money: left, total: lineup(next).total });
      }
    }
    states = [...groups.values()].flatMap((g) => g.sort((a, b) => b.total - a.total).slice(0, 6));
  }

  const worth = (s: State) => s.total - MIN_GAIN * s.moves.length;
  const clubs = (s: State) => {
    const count: Record<string, number> = {};
    for (const p of s.squad) if (p.pos !== 'HC') count[p.club] = (count[p.club] ?? 0) + 1;
    return Math.max(...Object.values(count));
  };
  const best = states.filter((s) => s.money > -1e-6 && (clubs(s) <= SAME_CLUB || !s.moves.length))
    .reduce((a, b) => (worth(b) > worth(a) + 1e-9 ? b : a));
  // Sales that free money come first, so each trade is affordable when it is made.
  return best.moves.sort((a, b) => (a.in.price - a.out.price) - (b.in.price - b.out.price));
}
