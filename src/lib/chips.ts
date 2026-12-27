import { project, type Match, type Projection } from './project.ts';
import type { Article, Player, Pos } from './types.ts';

export type ChipName = '3xc' | 'bboost' | 'freehit' | 'wildcard';
export type ChipOption = {
  gw: number;
  /** Extra points the chip is expected to bring. */
  points: number | null;
  /** The Triple Captain, his matches and the share of experts captaining him now. */
  player: Player | null; matches: Match[]; captain: number | null;
  /** Players of the experts' squad with two matches, and with none. */
  doubles: number; missing: number;
};
export type ChipReason = 'experts' | 'double' | 'blank' | 'expires' | null;
export type Chip = {
  name: ChipName; until: number;
  verdict: 'play' | 'wait' | 'keep';
  /** The gameweek to play it in; null when it is kept. */
  gw: number | null;
  reason: ChipReason;
  /** Share of experts playing it, from the article's gameweek. */
  experts: number | null;
  missing: number;
  /** The best and the second-best gameweek are too close to call. */
  close: boolean;
  options: ChipOption[];
  plans: { gw: number; player: string | null; percent: number | null }[];
};
export type ChipAdvice = {
  gw: number; expertsGw: number;
  /** Only the chips the owner still has. */
  personal: boolean;
  now: Chip[];
  next: { from: number; names: ChipName[] } | null;
};
export type Used = { name: string; event: number }[] | null;

export const CHIPS: Record<ChipName, string> = {
  '3xc': 'Triple Captain', bboost: 'Bench Boost', freehit: 'Free Hit', wildcard: 'Wildcard',
};
const ORDER = Object.keys(CHIPS) as ChipName[];
const HORIZON = 6; // later gameweeks cannot be projected sensibly
const EXPIRING = 3; // this close to the end, waiting for a double gameweek makes no sense
const POPULAR = 25; // % of experts playing a chip
const MANY = 4; // players of the squad without a match, or with two
const MINUTES = 60;
const CAPTAINED = 10; // % of experts captaining a player before he is worth a Triple Captain
const CLOSE = 0.5;
const XI: Record<Pos, [number, number]> = { GK: [1, 1], DEF: [3, 5], MID: [2, 5], FWD: [1, 3] };

export const sameChip = (name: string, chip: string) =>
  chip.toLowerCase().replace(/[^a-z]/g, '').startsWith((CHIPS[name as ChipName] ?? name).toLowerCase().replace(/[^a-z]/g, ''));

/** Points left on the bench by the best valid eleven of a full squad. */
function bench(squad: Projection[]): number | null {
  if (squad.length !== 15) return null;
  const sorted = [...squad].sort((a, b) => b.points - a.points);
  const eleven = new Set((Object.keys(XI) as Pos[]).flatMap((pos) => sorted.filter((p) => p.player.pos === pos).slice(0, XI[pos][0])));
  for (const p of sorted) {
    const same = [...eleven].filter((x) => x.player.pos === p.player.pos).length;
    if (eleven.size < 11 && !eleven.has(p) && same < XI[p.player.pos][1]) eleven.add(p);
  }
  return sorted.filter((p) => !eleven.has(p)).reduce((sum, p) => sum + p.points, 0);
}

export function chipAdvice(bootstrap: any, fixtures: any[], lives: Map<number, any[]>, article: Article, gw: number, used: Used): ChipAdvice {
  const windows: any[] = bootstrap.chips ?? [];
  const current = windows.filter((w) => w.start_event <= gw && gw <= w.stop_event);
  const left = ORDER.flatMap((name) => current.filter((w) => w.name === name
    && !used?.some((u) => u.name === name && u.event >= w.start_event && u.event <= w.stop_event)));

  const squad = new Set(article.template.map((t) => t.player.id));
  const favourites = new Set([...squad, ...article.captains.map((c) => c.player.id), ...article.in.map((m) => m.player.id)]);
  const fit = new Set(bootstrap.elements
    .filter((e: any) => e.status === 'a' || (e.chance_of_playing_next_round ?? 0) >= 75).map((e: any) => e.id));

  const last = Math.max(gw, ...left.map((w) => w.stop_event));
  const captains = new Set(article.captains.filter((c) => c.percent >= CAPTAINED).map((c) => c.player.id));
  const tripled = (all: Projection[]) => {
    const able = all.filter((p) => fit.has(p.player.id) && p.minutes >= MINUTES && p.matches.length).sort((a, b) => b.points - a.points);
    return able.find((p) => captains.has(p.player.id)) ?? able[0];
  };
  const weeks: number[] = bootstrap.events.map((e: any) => e.id).filter((g: number) => g >= gw && g <= Math.min(last, gw + HORIZON - 1)
    && fixtures.some((f) => f.event === g)); // a gameweek without a schedule is not a blank one
  const forecast = new Map(weeks.map((g) => {
    const all = project(bootstrap, fixtures, lives, g).filter((p) => favourites.has(p.player.id));
    return [g, { all, squad: all.filter((p) => squad.has(p.player.id)) }];
  }));

  const now = left.map((w): Chip => {
    const name = w.name as ChipName;
    const expiring = w.stop_event - gw < EXPIRING;
    const options = weeks.filter((g) => g <= w.stop_event).map((g): ChipOption => {
      const { all, squad: mine } = forecast.get(g)!;
      const best = name === '3xc' ? tripled(all) : undefined;
      const points = name === '3xc' ? best?.points ?? null : name === 'bboost' ? bench(mine) : null;
      return {
        gw: g,
        points: points === null ? null : Number(points.toFixed(1)),
        player: best?.player ?? null,
        matches: best?.matches ?? [],
        captain: article.captains.find((c) => c.player.id === best?.player.id)?.percent ?? null,
        doubles: mine.filter((p) => p.matches.length > 1).length,
        missing: mine.filter((p) => !p.matches.length).length,
      };
    });
    const experts = article.chips.find((c) => sameChip(name, c.chip))?.percent ?? null;
    const byPoints = options.filter((o) => o.points !== null).sort((a, b) => b.points! - a.points!);
    const blank = [...options].sort((a, b) => b.missing - a.missing)[0];
    const double = byPoints.find((o) => (name === '3xc' ? o.matches.length > 1 : o.doubles >= MANY));

    let target: number | null = null;
    let reason: ChipReason = null;
    if (article.gw === gw && (experts ?? 0) >= POPULAR) [target, reason] = [gw, 'experts'];
    else if (name === 'freehit' && blank?.missing >= MANY) [target, reason] = [blank.gw, 'blank'];
    else if (double) [target, reason] = [double.gw, 'double'];
    // A Wildcard pays off for longer the sooner it is played; a Free Hit is kept as insurance.
    else if (expiring) [target, reason] = [byPoints[0]?.gw ?? (name === 'wildcard' ? gw : w.stop_event), 'expires'];

    return {
      name,
      until: w.stop_event,
      verdict: target === null ? 'keep' : target === gw ? 'play' : 'wait',
      gw: target,
      reason,
      experts,
      missing: options.find((o) => o.gw === target)?.missing ?? 0,
      close: reason === 'expires' && byPoints.length > 1 && byPoints[0].points! - byPoints[1].points! < CLOSE,
      options,
      plans: (article.chipPlans ?? []).filter((p) => sameChip(name, p.chip) && p.gw >= gw && p.gw <= w.stop_event)
        .map((p) => ({ gw: p.gw, player: p.player?.name ?? null, percent: p.percent })),
    };
  });

  const end = Math.max(0, ...current.map((w) => w.stop_event));
  const later = windows.filter((w) => w.start_event > end);
  return {
    gw, expertsGw: article.gw, personal: used !== null, now,
    next: later.length ? { from: Math.min(...later.map((w) => w.start_event)), names: ORDER.filter((n) => later.some((w) => w.name === n)) } : null,
  };
}
