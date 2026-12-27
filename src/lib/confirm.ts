import { InvalidExtraction } from './article.ts';
import type { Article, Move, Player } from './types.ts';

const LEADING = 3;

const same = (a: Player, b: Player) => a.id === b.id;
const agreed = (where: string, a: number | null, b: number | null | undefined) => {
  if (a !== null && a === b) return a;
  if (a !== null) console.warn(`Not confirmed, left out: ${where} ${a} / ${b ?? '-'}`);
  return null;
};

/** Keeps only what two independent readings of the same video agree on. */
export function confirm(first: Article, second: Article): Article {
  const moves = (key: 'in' | 'out'): Move[] => {
    const confirmed = first[key].flatMap((m): Move[] => {
      const other = second[key].find((x) => same(x.player, m.player));
      const count = agreed(`${key} ${m.player.name}`, m.count, other?.count);
      const percent = agreed(`${key} % ${m.player.name}`, m.percent, other?.percent);
      return count === null && percent === null ? [] : [{ player: m.player, count, percent }];
    });
    // Dropping a leading transfer would make a smaller one look like the most popular.
    for (const lead of [...first[key].slice(0, LEADING), ...second[key].slice(0, LEADING)]) {
      if (lead.count !== null && !confirmed.some((m) => same(m.player, lead.player) && m.count !== null)) {
        throw new InvalidExtraction(`Readings disagree on a leading transfer: ${lead.player.name}`);
      }
    }
    return confirmed;
  };

  const [a, b] = [first.captains[0], second.captains[0]];
  if ((a || b) && !(a && b && same(a.player, b.player) && a.percent === b.percent)) {
    throw new InvalidExtraction('Readings disagree on the captain');
  }

  return {
    ...first,
    in: moves('in'),
    out: moves('out'),
    template: first.template.flatMap((t) => {
      const other = second.template.find((x) => same(x.player, t.player));
      return other ? [{ ...t, percent: agreed(`squad ${t.player.name}`, t.percent, other.percent) }] : [];
    }),
    captains: first.captains.filter((c) =>
      agreed(`captain ${c.player.name}`, c.percent, second.captains.find((x) => same(x.player, c.player))?.percent) !== null),
    chips: first.chips.filter((c) => second.chips.some((x) => x.chip === c.chip && x.percent === c.percent)),
    chipPlans: (first.chipPlans ?? []).flatMap((p) => {
      const other = second.chipPlans?.find((x) => x.chip === p.chip && x.gw === p.gw && x.player?.id === p.player?.id);
      return other ? [{ ...p, percent: agreed(`${p.chip} GW${p.gw}`, p.percent, other.percent) }] : [];
    }),
    recommended: first.recommended.filter((r) =>
      second.recommended.some((x) => same(x.in, r.in) && same(x.out, r.out) && x.priority === r.priority)),
  };
}
