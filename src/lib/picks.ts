import { chipAdvice, type ChipAdvice, type Used } from './chips.ts';
import { project, type Match, type Projection } from './project.ts';
import type { Article, Player, Pos } from './types.ts';

export type Pick = {
  player: Player; points: number; xg: number; xa: number; cleanSheet: number;
  matches: Match[]; later: Match[];
  /** Expert ownership when known. */
  experts: number | null;
  /** How many of the 100 experts sell this player now. */
  sold: number | null;
  /** How many of the experts' picks in this position have a lower projection. */
  beats: number;
};
export type Picks = {
  gw: number; deadline: string; createdAt: string; expertsGw: number; source: string;
  chips: ChipAdvice;
  positions: { pos: Pos; experts: Pick[]; challengers: Pick[] }[];
};

const OWNED = 30; // an expert ownership above this is no longer an alternative
const MINUTES = 60;
const CHALLENGERS = 5;
const REFRESH = 6 * 60 * 60 * 1000;

const source = (a: Article) => `${a.season}-gw${a.gw}-${a.video.kind}`;
const round = (n: number, digits: number) => Number(n.toFixed(digits));

export function buildPicks(bootstrap: any, fixtures: any[], lives: Map<number, any[]>, article: Article, now: Date, used: Used = null): Picks | null {
  const event = bootstrap.events.find((e: any) => new Date(e.deadline_time) > now);
  if (!event) return null;
  const gw: number = event.id;

  const known = new Map<number, number | null>();
  for (const m of article.in) known.set(m.player.id, m.percent);
  for (const t of article.template) known.set(t.player.id, t.percent);
  const favourites = new Set([
    ...article.template.map((t) => t.player.id),
    ...article.in.filter((m) => (m.percent ?? 0) > OWNED).map((m) => m.player.id),
  ]);

  const projections = project(bootstrap, fixtures, lives, gw);
  const nextTwo = [gw + 1, gw + 2].map((g) => new Map(
    project(bootstrap, fixtures, lives, g).map((p) => [p.player.id, p.matches]),
  ));
  const fit = new Set(bootstrap.elements
    .filter((e: any) => e.status === 'a' || (e.chance_of_playing_next_round ?? 0) >= 75)
    .map((e: any) => e.id));

  const positions = (['GK', 'DEF', 'MID', 'FWD'] as Pos[]).map((pos) => {
    const all = projections.filter((p) => p.player.pos === pos).sort((a, b) => b.points - a.points);
    const experts = all.filter((p) => favourites.has(p.player.id));
    const pick = (p: Projection): Pick => ({
      player: p.player,
      points: round(p.points, 1),
      xg: round(p.xg, 2),
      xa: round(p.xa, 2),
      cleanSheet: Math.round(p.cleanSheet * 100),
      matches: p.matches,
      later: nextTwo.flatMap((m) => m.get(p.player.id) ?? []),
      experts: known.get(p.player.id) ?? null,
      sold: article.out.find((m) => m.player.id === p.player.id)?.count ?? null,
      beats: experts.filter((e) => e.points < p.points).length,
    });
    return {
      pos,
      experts: experts.map(pick),
      challengers: all
        .filter((p) => !favourites.has(p.player.id) && p.minutes >= MINUTES && p.matches.length && fit.has(p.player.id))
        .slice(0, CHALLENGERS).map(pick),
    };
  });
  return {
    gw, deadline: event.deadline_time, createdAt: now.toISOString(), expertsGw: article.gw, source: source(article),
    chips: chipAdvice(bootstrap, fixtures, lives, article, gw, used), positions,
  };
}

export const isFresh = (picks: Picks | null, article: Article, now: Date) =>
  !!picks?.chips && picks.source === source(article) && new Date(picks.deadline) > now &&
  now.getTime() - Date.parse(picks.createdAt) < REFRESH;
