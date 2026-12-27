import type { Article, Player } from './types.ts';

/**
 * Compares two independent readings of the same video. A figure they disagree on is removed.
 * Squad percentages are the least reliable part of a reading, so they always need a second one.
 */
export function confirm(first: Article, second: Article | null): Article {
  const twin = <T extends { player: Player }>(list: T[] | undefined, row: T) =>
    list?.find((x) => x.player.id === row.player.id);
  const agree = (where: string, a: number | null, b: number | null | undefined) => {
    if (a === null || b === null || b === undefined || a === b) return a;
    console.warn(`Readings disagree, left out: ${where} ${a} / ${b}`);
    return null;
  };
  const moves = (key: 'in' | 'out') => first[key].map((m) => {
    const other = twin(second?.[key], m);
    return {
      ...m,
      count: agree(`${key} ${m.player.name}`, m.count, other?.count),
      percent: agree(`${key}% ${m.player.name}`, m.percent, other?.percent),
    };
  });

  return {
    ...first,
    in: moves('in'),
    out: moves('out'),
    template: first.template.map((t) => {
      const other = twin(second?.template, t)?.percent ?? null;
      return { ...t, percent: other === null ? null : agree(`squad ${t.player.name}`, t.percent, other) };
    }),
    captains: first.captains.filter((c) =>
      agree(`captain ${c.player.name}`, c.percent, twin(second?.captains, c)?.percent) !== null),
    chips: first.chips.filter((c) =>
      agree(c.chip, c.percent, second?.chips.find((x) => x.chip === c.chip)?.percent) !== null),
  };
}
