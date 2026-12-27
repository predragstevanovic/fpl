const LETTERS: Record<string, string> = { đ: 'd', ł: 'l', ø: 'o', ı: 'i', ß: 'ss' };
const words = (name: string) => name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/[đłøıß]/g, (c) => LETTERS[c]).replace(/[.'’]/g, '').split(/[^a-z0-9]+/)
  .filter((w) => w && !/^(jr|sr|ii|iii)$/.test(w));

/** Finds a player by the way another site spells the name; null when none or several fit. */
export function finder<T extends { name: string }>(players: T[]) {
  const all = players.map((player) => ({ player, w: words(player.name) }));
  return (name: string): T | null => {
    const [first = '', ...rest] = words(name);
    const same = all.filter(({ w }) => w.join('') === first + rest.join(''));
    if (same.length === 1) return same[0].player;
    const close = all.filter(({ w }) => rest.length > 0 && w.slice(1).join('') === rest.join('')
      && w[0][0] === first[0] && (w[0].length === 1 || first.length === 1));
    return close.length === 1 ? close[0].player : null;
  };
}
