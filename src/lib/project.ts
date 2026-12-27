import { toPlayers } from './players.ts';
import type { Player, Pos } from './types.ts';

export type Match = { gw: number; opponent: string; home: boolean; difficulty: number };
export type Projection = {
  player: Player;
  points: number;
  xg: number;
  xa: number;
  /** Chance of a clean sheet, 0-1 (the best match of a double gameweek). */
  cleanSheet: number;
  minutes: number;
  matches: Match[];
};

type Live = { id: number; stats: Record<string, any> };
type Fixture = { event: number | null; team_h: number; team_a: number; team_h_difficulty: number; team_a_difficulty: number };

const DECAY = 0.88; // each older gameweek counts this much less, so recent form leads
const RECENT = 5; // gameweeks used for expected minutes
const HOME = 1.1;
const AWAY = 0.9;
const TEAM_PRIOR = 3; // matches of an average club mixed into every club
const PLAYER_PRIOR = 270; // minutes of an average player mixed into every player
const GOAL: Record<Pos, number> = { GK: 10, DEF: 6, MID: 5, FWD: 4 };
const CLEAN: Record<Pos, number> = { GK: 4, DEF: 4, MID: 1, FWD: 0 };
const DEFENSIVE: Record<Pos, number> = { GK: Infinity, DEF: 10, MID: 12, FWD: 12 };

/** Expected value of floor(goals / 2), the points a defence loses for goals conceded. */
const concededPairs = (mean: number) => {
  let p = Math.exp(-mean);
  let sum = 0;
  for (let k = 1; k < 10; k++) {
    p *= mean / k;
    sum += Math.floor(k / 2) * p;
  }
  return sum;
};

/** Expected FPL points of every player in gameweek `gw`, from earlier gameweeks only. */
export function project(bootstrap: any, fixtures: Fixture[], lives: Map<number, Live[]>, gw: number): Projection[] {
  const players = toPlayers(bootstrap);
  const raw = new Map<number, any>(bootstrap.elements.map((e: any) => [e.id, e]));
  const clubs = new Map<number, string>(bootstrap.teams.map((t: any) => [t.id, t.short_name]));
  const past = [...lives.keys()].filter((g) => g < gw).sort((a, b) => a - b);
  const weight = (g: number) => DECAY ** (gw - 1 - g);

  // Club strength: expected goals created and allowed, relative to an average club.
  const made = new Map<number, number>();
  const allowed = new Map<number, number>();
  const played = new Map<number, number>();
  const add = (m: Map<number, number>, k: number, v: number) => m.set(k, (m.get(k) ?? 0) + v);
  let goals = 0;
  let sides = 0;
  for (const g of past) {
    const round = fixtures.filter((f) => f.event === g);
    const matches = new Map<number, number>();
    for (const f of round) { add(matches, f.team_h, 1); add(matches, f.team_a, 1); }
    const total = new Map<number, number>();
    for (const e of lives.get(g)!) {
      const club = raw.get(e.id)?.team;
      if (club) add(total, club, Number(e.stats.expected_goals));
    }
    for (const f of round) {
      for (const [club, other, venue] of [[f.team_h, f.team_a, HOME], [f.team_a, f.team_h, AWAY]]) {
        const xg = (total.get(club) ?? 0) / matches.get(club)! / venue;
        add(made, club, xg * weight(g));
        add(allowed, other, xg * weight(g));
        add(played, club, weight(g));
        goals += xg * weight(g);
        sides += weight(g);
      }
    }
  }
  const average = sides ? goals / sides : 1.4;
  const strength = (m: Map<number, number>, club: number) =>
    ((m.get(club) ?? 0) + TEAM_PRIOR * average) / ((played.get(club) ?? 0) + TEAM_PRIOR) / average;

  // Player rates per minute, pulled towards the average of the position when minutes are few.
  const KEYS = ['xg', 'xa', 'bonus', 'saves', 'defensive'] as const;
  type Sums = Record<(typeof KEYS)[number] | 'minutes', number>;
  const empty = (): Sums => ({ xg: 0, xa: 0, bonus: 0, saves: 0, defensive: 0, minutes: 0 });
  const sums = new Map<number, Sums>(players.map((p) => [p.id, empty()]));
  const byPos: Record<Pos, Sums> = { GK: empty(), DEF: empty(), MID: empty(), FWD: empty() };
  const position = new Map(players.map((p) => [p.id, p.pos]));
  const recent = new Map<number, { minutes: number; weight: number }>();
  for (const g of past) {
    const w = weight(g);
    for (const { id, stats } of lives.get(g)!) {
      const pos = position.get(id);
      if (!pos) continue;
      if (g >= gw - RECENT) {
        const r = recent.get(id) ?? { minutes: 0, weight: 0 };
        const games = Math.max(1, fixtures.filter((f) => f.event === g && (f.team_h === raw.get(id).team || f.team_a === raw.get(id).team)).length);
        r.minutes += (w * stats.minutes) / games;
        r.weight += w;
        recent.set(id, r);
      }
      const row = {
        xg: Number(stats.expected_goals), xa: Number(stats.expected_assists), bonus: stats.bonus, saves: stats.saves,
        defensive: stats.defensive_contribution >= DEFENSIVE[pos] ? 90 / Math.max(stats.minutes, 45) : 0, minutes: stats.minutes,
      };
      for (const target of [sums.get(id)!, byPos[pos]]) {
        for (const k of [...KEYS, 'minutes'] as const) target[k] += w * row[k];
      }
    }
  }

  const upcoming = fixtures.filter((f) => f.event === gw);
  return players.map((player): Projection => {
    const { pos } = player;
    const e = raw.get(player.id);
    const mine = sums.get(player.id)!;
    const typical = byPos[pos];
    const rate = (k: (typeof KEYS)[number]) =>
      (mine[k] + PLAYER_PRIOR * (typical.minutes ? typical[k] / typical.minutes : 0)) / (mine.minutes + PLAYER_PRIOR);

    const r = recent.get(player.id);
    const chance = e.chance_of_playing_next_round === null || e.chance_of_playing_next_round === undefined
      ? (e.status === 'a' ? 1 : 0)
      : e.chance_of_playing_next_round / 100;
    const minutes = r ? (r.minutes / r.weight) * chance : 0;
    const share = minutes / 90;

    const result: Projection = { player, points: 0, xg: 0, xa: 0, cleanSheet: 0, minutes, matches: [] };
    for (const f of upcoming) {
      const home = f.team_h === e.team;
      if (!home && f.team_a !== e.team) continue;
      const other = home ? f.team_a : f.team_h;
      const boost = strength(allowed, other) * (home ? HOME : AWAY);
      const against = average * strength(made, other) * strength(allowed, e.team) * (home ? AWAY : HOME);
      const xg = rate('xg') * minutes * boost;
      const xa = rate('xa') * minutes * boost;
      const clean = Math.exp(-against);
      result.xg += xg;
      result.xa += xa;
      result.cleanSheet = Math.max(result.cleanSheet, clean);
      result.matches.push({ gw, opponent: clubs.get(other) ?? '', home, difficulty: home ? f.team_h_difficulty : f.team_a_difficulty });
      result.points += 2 * share + xg * GOAL[pos] + xa * 3 + clean * CLEAN[pos] * share + rate('bonus') * minutes + rate('defensive') * minutes * 2;
      if (pos === 'GK' || pos === 'DEF') result.points -= concededPairs(against) * share;
      if (pos === 'GK') result.points += (rate('saves') * minutes * (against / average)) / 3;
    }
    return result;
  });
}
