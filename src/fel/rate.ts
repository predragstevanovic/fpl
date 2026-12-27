import { coachPoints, type Game, type Outlook } from './odds.ts';
import type { Pos } from './team.ts';

/** Results by round, and everyone's fantasy points in the rounds they played. */
export interface History { games: Record<number, Game[]>; points: Record<number, Record<number, number>> }

const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
const round1 = (n: number) => Math.round(n * 10) / 10;

export function form(by: Record<number, number>, last: number) {
  const over = (rounds: number) => {
    const played = Object.entries(by).filter(([r]) => +r > last - rounds && +r <= last).map(([, v]) => v);
    return played.length ? round1(mean(played)) : null;
  };
  return { season: over(99), last10: over(10), last5: over(5), games: Object.keys(by).length };
}

/**
 * Expected fantasy points: first the odds, then form. A coach depends on the odds alone.
 * On rounds 9 to 19 of 2026-27 the power 1.5 gave the best top picks among those tried.
 */
export function project(p: { id: number; club: string; pos: Pos; chance: number }, history: History, next: number, outlook: Outlook | null): number {
  if (!outlook) return 0;
  if (p.pos === 'HC') return round1(coachPoints(outlook) * p.chance);
  const by = history.points[p.id] ?? {};
  const played = Object.keys(by).map(Number).filter((r) => r < next).sort((a, b) => a - b);
  if (!played.length) return 0;

  const results = Object.values(history.games).flat().filter(([h, a]) => h === p.club || a === p.club)
    .map(([h, , hs, as]) => (h === p.club ? [hs, as] : [as, hs]));
  const usual = results.length ? mean(results.map(([own]) => own)) : outlook.own;
  const won = results.length ? results.filter(([own, opp]) => own > opp).length / results.length : 0.5;
  // A player gets 10% more when the club wins.
  const odds = (outlook.own / usual) ** 1.5 * ((1 + 0.1 * outlook.win) / (1 + 0.1 * won));

  const last = (n: number) => mean(played.slice(-n).map((r) => by[r]));
  const base = 0.4 * last(99) + 0.3 * last(10) + 0.3 * last(5);
  const steady = (base * played.length + 7 * 2) / (played.length + 2);
  const recent = played.filter((r) => r >= next - 5).length / 5;
  const plays = played.at(-1) === next - 1 ? 1 : 0.8 * recent;
  return round1(steady * odds * plays * p.chance);
}
