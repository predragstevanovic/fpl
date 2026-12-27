/** What to expect of one club in its next game. Points are the club's and its opponent's. */
export interface Outlook { win: number; own: number; opp: number; price: number | null; real: boolean }
export type Game = [home: string, away: string, homeScore: number, awayScore: number];

const SD = 12; // how far a EuroLeague margin usually lands from the expected one
const TOTAL = 165;
const round = (n: number, step: number) => Number((Math.round(n / step) * step).toFixed(2));
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

/** Normal distribution function. */
function phi(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const tail = 0.3989423 * Math.exp((-z * z) / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - tail : tail;
}
/** The margin that gives this chance to win. */
function margin(win: number): number {
  let [low, high] = [-60, 60];
  for (let i = 0; i < 40; i++) {
    const mid = (low + high) / 2;
    if (phi(mid / SD) < win) low = mid; else high = mid;
  }
  return low;
}

const CLUBS: Record<string, RegExp> = {
  EFS: /efes/i, MIL: /milan/i, BAR: /barcelona|bar[cç]a/i, BJK: /be[sş]ikta/i, CZV: /zvezda|red star/i, DUB: /dubai/i,
  BAY: /bayern/i, FBT: /fenerbah/i, HTA: /hapoel/i, KBA: /baskonia/i, ASV: /asvel|villeurbanne/i, MTA: /maccabi/i,
  OLY: /olympia[ck]os/i, PAO: /panathinaikos/i, PBB: /paris/i, PAR: /partizan/i, RMB: /real madrid/i, VBC: /valencia/i,
  VIR: /virtus|bologna/i, ZAL: /[zž]algiris/i,
};

/** Reads The Odds API: the median bookmaker for each game of the round. */
export function readOdds(events: any[], games: [string, string][]) {
  const outlook: Record<string, Outlook> = {};
  const unknown = new Set<string>();
  const code = (name: string) => {
    const found = Object.keys(CLUBS).find((c) => CLUBS[c].test(name));
    if (!found) unknown.add(name);
    return found;
  };
  for (const e of events) {
    const [home, away] = [code(e.home_team), code(e.away_team)];
    if (!games.some(([h, a]) => h === home && a === away)) continue;
    const values = (market: string, name: string, field: 'price' | 'point'): number[] =>
      e.bookmakers.flatMap((b: any) => b.markets.filter((m: any) => m.key === market)
        .flatMap((m: any) => m.outcomes.filter((o: any) => o.name === name).map((o: any) => o[field])));
    const [h, a] = [values('h2h', e.home_team, 'price'), values('h2h', e.away_team, 'price')];
    if (!h.length || !a.length) continue;
    const [ph, pa] = [median(h), median(a)];
    const win = (1 / ph) / (1 / ph + 1 / pa); // without the bookmaker's margin
    const spreads = values('spreads', e.home_team, 'point');
    const totals = values('totals', 'Over', 'point');
    const diff = spreads.length ? -median(spreads) : round(margin(win), 0.5);
    const total = totals.length ? median(totals) : TOTAL;
    const [hp, ap] = [(total + diff) / 2, (total - diff) / 2];
    outlook[home!] = { win: round2(win), own: hp, opp: ap, price: ph, real: true };
    outlook[away!] = { win: round2(1 - win), own: ap, opp: hp, price: pa, real: true };
  }
  return { outlook, unknown: [...unknown] };
}
const round2 = (n: number) => Math.round(n * 100) / 100;

/** A stand-in until odds are out: attack and defence so far, pulled towards the league average. */
export function estimate(games: Record<number, Game[]>, next: number, fixtures: [string, string][]): Record<string, Outlook> {
  const scored: Record<string, number[]> = {};
  const allowed: Record<string, number[]> = {};
  for (const [r, list] of Object.entries(games)) {
    if (+r >= next) continue;
    for (const [h, a, hs, as] of list) {
      (scored[h] ??= []).push(hs); (allowed[h] ??= []).push(as);
      (scored[a] ??= []).push(as); (allowed[a] ??= []).push(hs);
    }
  }
  const all = Object.values(scored).flat();
  const league = all.length ? mean(all) : TOTAL / 2;
  const pull = (a: number[] = []) => (a.length ? ((mean(a) - league) * a.length) / (a.length + 8) : 0);
  const out: Record<string, Outlook> = {};
  for (const [h, a] of fixtures) {
    const hp = round(league + pull(scored[h]) + pull(allowed[a]) + 2, 0.1);
    const ap = round(league + pull(scored[a]) + pull(allowed[h]) - 2, 0.1);
    const win = round2(phi((hp - ap) / SD));
    out[h] = { win, own: hp, opp: ap, price: null, real: false };
    out[a] = { win: round2(1 - win), own: ap, opp: hp, price: null, real: false };
  }
  return out;
}

/** The game's points for a coach: they depend only on the size of the win or loss. */
export function coachPoints(o: Outlook): number {
  const diff = o.own - o.opp;
  const between = (low: number, high: number) => phi((high - diff) / SD) - phi((low - diff) / SD);
  return 10 * between(0, 10.5) + 20 * between(10.5, 20.5) + 25 * between(20.5, 99)
    - 5 * between(-10.5, 0) - 10 * between(-20.5, -10.5) - 20 * between(-99, -20.5);
}
