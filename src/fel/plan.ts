import { bestMoves, lineup, type Move, type Rated } from './team.ts';

/** The club's jersey picture in the official game, and the number to put on it. */
export interface Kit { number: string; jersey: string; color: string }
/** Everything the site knows about one player or coach for the next round. */
export interface Card extends Rated, Kit {
  opponent: string; home: boolean;
  /** Chance that the club wins, and whether it comes from real odds. */
  win: number; real: boolean;
  games: number; season: number | null; last10: number | null; last5: number | null;
  chance: number; popularity: number; sphere: boolean;
}
/** The shape the mobile app reads. */
export interface AppPlan {
  round: number; deadline: string; creditsLeft: number;
  team: { name: string; pos: string; credits: number; points: number; bench: boolean }[];
  moves: { out: string; in: string; reason: string }[];
}

/** The forecast was only checked on players with at least three games. */
export const proven = (c: Card) => c.pos === 'HC' || c.games >= 3;
const SPHERE = 1; // points a Basketball Sphere pick is worth when choosing trades
const RARE = 0.5; // points for a player nobody ahead of you has
const round1 = (n: number) => Math.round(n * 10) / 10 + 0;

const odds = (c: Card) => `${c.real ? 'kvote' : 'procena'}: ${c.club} ${Math.round(c.win * 100)}% za pobedu protiv ${c.opponent}`;

function reason({ out, in: into }: { out: Card; in: Card }, ahead: number[][]): string {
  const why = out.chance === 0 ? 'ne igra (povreda)'
    : out.chance < 1 ? 'upitan zbog povrede'
    : out.price - into.price >= 3 && out.points > into.points ? 'prodaja plaća jače pojačanje'
    : out.pos === 'HC' || out.win < 0.45 ? odds(out)
    : `forma ${(out.last5 ?? out.season ?? 0).toFixed(1)} u 5 kola`;
  const plus = [odds(into)];
  if (into.pos !== 'HC' && into.last5 !== null) plus.push(`forma ${into.last5.toFixed(1)} u 5 kola`);
  if (out.price - into.price >= 3) plus.push(`oslobađa ${(out.price - into.price).toFixed(1)} kredita`);
  if (into.sphere) plus.push('preporuka Basketball Sphere');
  if (ahead.length && !ahead.some((t) => t.includes(into.id))) plus.push('nema ga niko ispred tebe');
  return `${out.name}: ${why}. ${into.name}: ${plus.join(', ')}.`;
}

export function makePlan(o: {
  round: number; deadline: string; credits: number; limit: number;
  squad: Card[]; bench: number[]; market: Card[]; ahead: number[][];
}) {
  const bonus = (c: Card): Card => ({
    ...c, points: c.points && c.points + (c.sphere ? SPHERE : 0) + (o.ahead.length && !o.ahead.some((t) => t.includes(c.id)) ? RARE : 0),
  });
  const money = round1(o.credits - o.squad.reduce((s, c) => s + c.price, 0));
  const cards = new Map([...o.market, ...o.squad].map((c) => [c.id, c]));
  const moves = bestMoves(o.squad.map(bonus), o.market.filter(proven).map(bonus), money, o.limit)
    .map((m: Move) => ({ out: cards.get(m.out.id)!, in: cards.get(m.in.id)! }));
  const after = o.squad.map((c) => moves.find((m) => m.out === c)?.in ?? c);
  const app: AppPlan = {
    round: o.round,
    deadline: o.deadline.replace(/\.\d+Z$/, 'Z'),
    creditsLeft: money,
    team: o.squad.map((c) => ({ name: c.name, pos: c.pos, credits: c.price, points: c.points, bench: o.bench.includes(c.id) })),
    moves: moves.map((m) => ({ out: m.out.name, in: m.in.name, reason: reason(m, o.ahead) })),
  };
  const best = lineup(after);
  const names = (list: Rated[]) => list.map((p) => {
    const { name, pos, club, price, points, number, jersey, color } = cards.get(p.id)!;
    return { name, pos, club, credits: price, points, number, jersey, color };
  });
  return {
    app,
    lineup: {
      starters: names(best.starters), sixth: names([best.sixth])[0], bench: names(best.bench), coach: names([best.coach])[0],
      captain: best.captain.name, total: round1(best.total), before: round1(lineup(o.squad).total),
    },
    alerts: o.squad.filter((c) => c.chance < 1).map((c) => ({ name: c.name, chance: c.chance })),
  };
}
