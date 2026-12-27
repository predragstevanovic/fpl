import type { Article, Move, Pos, Priority } from './types.ts';

const DAYS: Record<string, string> = {
  Mon: 'ponedeljak', Tue: 'utorak', Wed: 'sreda', Thu: 'četvrtak', Fri: 'petak', Sat: 'subota', Sun: 'nedelja',
};
const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Belgrade', weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit',
});

export function formatDeadline(iso: string): string {
  const p = Object.fromEntries(clock.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${DAYS[p.weekday]} ${Number(p.day)}.${Number(p.month)}. u ${p.hour}:${p.minute}`;
}

export const figure = (n: number | null, suffix = '') => (n === null ? '–' : `${n}${suffix}`);

export const POSITIONS: { pos: Pos; label: string }[] = [
  { pos: 'GK', label: 'Golmani' },
  { pos: 'DEF', label: 'Odbrana' },
  { pos: 'MID', label: 'Vezni red' },
  { pos: 'FWD', label: 'Napad' },
];
export const PRIORITIES: Record<Priority, string> = { HIGH: 'Visok prioritet', MEDIUM: 'Srednji prioritet', LOW: 'Nizak prioritet' };

const top = (moves: Move[]) =>
  moves.filter((m) => m.count !== null).slice(0, 3).map((m) => `${m.player.name} (${m.count})`).join(', ');

export function summary(a: Article): string {
  const parts: string[] = [];
  if (top(a.in)) parts.push(`Najviše dovode: ${top(a.in)}.`);
  if (top(a.out)) parts.push(`Najviše prodaju: ${top(a.out)}.`);
  if (a.captains[0]) parts.push(`Kapiten: ${a.captains[0].player.name} ${a.captains[0].percent}%.`);
  return parts.join(' ');
}

/** The one move to put on top: the first approved transfer, else the most popular sale and buy. */
export const mainMove = (a: Article) => {
  const pick = a.recommended[0] ?? { out: a.out[0].player, in: a.in[0].player };
  return {
    approved: a.recommended.length > 0,
    out: a.out.find((m) => m.player.id === pick.out.id) ?? { player: pick.out, count: null, percent: null },
    in: a.in.find((m) => m.player.id === pick.in.id) ?? { player: pick.in, count: null, percent: null },
  };
};

export const headline = (a: Article) => {
  const m = mainMove(a);
  return `GW${a.gw}: ${m.out.player.name} → ${m.in.player.name}`;
};
