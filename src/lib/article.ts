import type { Article, Move, Player, Pos, Priority, Raw, Video } from './types.ts';
import { matchPlayer, toPlayers } from './players.ts';

/** The video was read, but the result cannot be trusted. */
export class InvalidExtraction extends Error {}

const percent = (n: number | null | undefined) => (typeof n === 'number' && n >= 0 && n <= 100 ? n : null);
/** 100 experts are asked, so no count can exceed 100 or the number of owners. */
const count = (n: number | null | undefined, max: number | null = 100) =>
  typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= Math.min(100, max ?? 100) ? n : null;

/** "37 of 63 owners" and "59%" must describe the same thing; if not, one of them was misread. */
const consistent = (t: Raw['transfersOut'][number]) =>
  t.count === null || !t.ownersBefore || t.percentOfOwnersSelling === null || t.count > t.ownersBefore ||
  t.count > 100 || percent(t.percentOfOwnersSelling) === null ||
  Math.abs((100 * t.count) / t.ownersBefore - t.percentOfOwnersSelling) <= 1;

const PRIORITY_ORDER: Priority[] = ['HIGH', 'MEDIUM', 'LOW'];
const byCount = (a: Move, b: Move) => (b.count ?? -1) - (a.count ?? -1) || (b.percent ?? -1) - (a.percent ?? -1);
const byPercent = (a: { percent: number | null }, b: { percent: number | null }) => (b.percent ?? -1) - (a.percent ?? -1);

export function buildArticle(raw: Raw, video: Video, bootstrap: any, now: Date): Article {
  if (raw.gameweek !== video.gw) throw new InvalidExtraction(`Expected GW${video.gw}, read GW${raw.gameweek}`);

  const players = toPlayers(bootstrap);
  const unmatched = new Set<string>();
  const find = (name: string, pos?: string | null): Player | null => {
    const player = matchPlayer(name, players, (pos || undefined) as Pos | undefined);
    if (!player) unmatched.add(name);
    return player;
  };
  const move = (name: string, pos: string | null | undefined, n: number | null, p: number | null): Move[] => {
    const player = find(name, pos);
    return player && (n !== null || p !== null) ? [{ player, count: n, percent: p }] : [];
  };

  const out = raw.transfersOut
    .filter(consistent)
    .flatMap((t) => move(t.player, t.position, count(t.count, t.ownersBefore), percent(t.percentOfOwnersSelling)))
    .sort(byCount);
  const into = raw.transfersIn
    .flatMap((t) => move(t.player, t.position, count(t.count), percent(t.expertOwnershipAfterPercent)))
    .sort(byCount);

  for (const list of [raw.transfersIn, raw.transfersOut]) {
    const leading = [...list].sort((a, b) => (b.count ?? 0) - (a.count ?? 0)).slice(0, 3);
    const unknown = leading.find((t) => unmatched.has(t.player));
    if (unknown) throw new InvalidExtraction(`A leading transfer is not in FPL: ${unknown.player}`);
  }

  const needed = video.kind === 'long' ? 3 : 1;
  if (out.length < needed || into.length < needed) {
    throw new InvalidExtraction(`Too few transfers: ${into.length} in, ${out.length} out`);
  }

  const event = bootstrap.events.find((e: any) => e.id === video.gw);
  if (!event) throw new InvalidExtraction(`GW${video.gw} is not in the FPL calendar`);
  const start = new Date(bootstrap.events[0].deadline_time).getUTCFullYear();

  return {
    season: `${start}-${String(start + 1).slice(2)}`,
    gw: video.gw,
    deadline: event.deadline_time,
    late: now > new Date(event.deadline_time),
    video,
    createdAt: now.toISOString(),
    in: into,
    out,
    template: raw.template.flatMap((t) => {
      const player = find(t.player, t.position);
      return player ? [{ player, percent: percent(t.ownershipPercent) }] : [];
    }).sort(byPercent),
    captains: raw.captains.flatMap((c) => {
      const player = find(c.player);
      const p = percent(c.percent);
      return player && p !== null ? [{ player, percent: p }] : [];
    }).sort(byPercent),
    chips: raw.chips.flatMap((c) => {
      const p = percent(c.percent);
      return p === null ? [] : [{ chip: c.chip, percent: p }];
    }),
    chipPlans: (raw.chipPlans ?? []).flatMap((p) => {
      const known = p.gameweek !== null && p.gameweek >= video.gw && bootstrap.events.some((e: any) => e.id === p.gameweek);
      return known ? [{ chip: p.chip, gw: p.gameweek!, player: p.player ? find(p.player) : null, percent: percent(p.percent) }] : [];
    }),
    recommended: raw.recommended.flatMap((r) => {
      const from = find(r.out);
      const to = find(r.in);
      const priority = r.priority.toUpperCase();
      return from && to && ['HIGH', 'MEDIUM', 'LOW'].includes(priority)
        ? [{ out: from, in: to, priority: priority as Priority }]
        : [];
    }).sort((a, b) => PRIORITY_ORDER.indexOf(a.priority) - PRIORITY_ORDER.indexOf(b.priority)),
    deadlines: bootstrap.events.map((e: any) => ({ gw: e.id, at: e.deadline_time })),
    unmatched: [...unmatched],
  };
}
