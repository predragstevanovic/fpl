import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { game, Hidden, page } from '../src/fel/api.ts';
import { chance, freshReport, parseReport, type Saved } from '../src/fel/injuries.ts';
import { finder } from '../src/fel/names.ts';
import { estimate, readOdds, type Game, type Outlook } from '../src/fel/odds.ts';
import { makePlan, proven, type Card } from '../src/fel/plan.ts';
import { form, project, type History } from '../src/fel/rate.ts';
import { open, seal } from '../src/fel/seal.mjs';
import { parsePicks } from '../src/fel/sphere.ts';
import { teamValue, tradeLimit, type Pos } from '../src/fel/team.ts';
import { textId, translate } from '../src/fel/translate.ts';
import type { FelArticle, League } from '../src/fel/types.ts';

const { FEL_TOKEN, FEL_KEY, ODDS_API_KEY, GEMINI_API_KEY } = process.env;
if (!FEL_TOKEN || !FEL_KEY) throw new Error('FEL_TOKEN and FEL_KEY are needed');
const LEAGUE = 197427;
const DIR = 'content/fel';
const POS: Record<string, Pos> = { Guard: 'G', Forward: 'F', Center: 'C', 'Head Coach': 'HC' };
const HOUR = 3_600_000;
const now = Date.now();

const load = <T>(file: string, empty: T): T => (existsSync(`${DIR}/${file}`) ? JSON.parse(readFileSync(`${DIR}/${file}`, 'utf8')) : empty);
const save = (file: string, data: unknown, indent?: number) => writeFileSync(`${DIR}/${file}`, `${JSON.stringify(data, null, indent)}\n`);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
// The game writes "Hayes-davis".
const fullName = (p: any) => `${p.first_name} ${p.last_name}`.trim().replace(/-\p{Ll}/gu, (c) => c.toUpperCase());
const problems: string[] = [];
/** One broken source must not stop the others, but the run ends red. */
async function attempt<T>(name: string, work: () => Promise<T>): Promise<T | null> {
  try { return await work(); } catch (e) { problems.push(`${name}: ${(e as Error).message}`); return null; }
}

const api = game(FEL_TOKEN);
const config = await api.one('leagues/10/config');
const { current_matchday: current, current_players_list_id: list, current_competition_id: competition, current_schedule_id: calendar } = config;
if (!current) { console.log('EuroLeague: no round ahead'); process.exit(); }
const round: number = current.number;
const matchdayId = (r: number) => config.matchdays?.find((m: any) => m.number === r)?.id ?? current.id - round + r;
const matches = async (r: number) => (await api.one(`schedules/${calendar}/matchdays/${matchdayId(r)}`)).rounds
  .flatMap((d: any) => d.matches.map((m: any) => ({ ...m, day: d.number })));

const [me] = await api.one('user/fantasy-teams?league=10&game_mode=1');
const myTeam = await api.one(`fantasy-teams/${me.id}/matchdays/${current.id}`);
const trades = tradeLimit(myTeam);

// Finished rounds never change, so each is read once.
const history = load<History>('history.json', { games: {}, points: {} });
const finished: number = config.previous_matchday?.number ?? 0;
for (let r = 1; r <= finished; r++) {
  if (history.games[r]) continue;
  const rows = await api.pages(`competitions/${competition}/stats/players/table?matchdays=${matchdayId(r)}`, (d) => d.players);
  for (const { id, row } of rows) {
    const played = row[2] === 'Head Coach' ? row.slice(18).some((x: string) => +x > 0) : row.slice(7, 18).some((x: string) => +x > 0);
    if (played) (history.points[id] ??= {})[r] = +row[4];
  }
  history.games[r] = (await matches(r)).filter((m: any) => m.home_team.score !== null)
    .map((m: any): Game => [m.home_team.abbreviation, m.away_team.abbreviation, m.home_team.score, m.away_team.score]);
  save('history.json', history);
}

const fixtures = await matches(round);
const first = Math.min(...fixtures.map((m: any) => Date.parse(m.started_at)));
const deadline = new Date(first - 60_000).toISOString();
const started = now >= first - 60_000;
const season = `${new Date(first - 200 * 24 * HOUR).getUTCFullYear()}-${String(new Date(first - 200 * 24 * HOUR).getUTCFullYear() + 1).slice(2)}`;
const pairs: [string, string][] = fixtures.map((m: any) => [m.home_team.abbreviation, m.away_team.abbreviation]);

const kits = new Map<string, any>(config.teams.map((t: any) => [t.abbreviation, t]));
const kit = (p: any) => {
  const club = kits.get(p.team.abbreviation);
  const coach = p.position.name === 'Head Coach';
  return { number: coach ? '' : String(p.jersey ?? ''), jersey: (coach ? club?.coach_jersey_url : club?.player_jersey_url) ?? '', color: club?.number_color ?? '#ffffff' };
};

const listed = await api.pages(`players-lists/${list}/matchdays/${current.id}/players`, (d) => d);
const players = listed.map((p: any) => ({
  id: p.id as number, name: fullName(p), pos: POS[p.position.name], club: p.team.abbreviation as string,
  price: p.quotation as number, day: p.round?.number ?? 1, popularity: Math.round((p.popularity ?? 0) * 100),
  ...kit(p), flagged: Boolean(p.is_injured) || p.probability_of_playing === 0,
}));

mkdirSync(`${DIR}/articles/${season}`, { recursive: true });
const file = `articles/${season}/r${round}.json`;
const old = load<FelArticle | null>(file, null);
const before = old ?? newest();
function newest(): FelArticle | null {
  const rounds = readdirSync(`${DIR}/articles/${season}`).map((f) => +f.slice(1, -5)).sort((a, b) => b - a);
  return rounds.length ? load<FelArticle | null>(`articles/${season}/r${rounds[0]}.json`, null) : null;
}

// Odds: read three times a day, and every hour in the last hours before the round.
interface OddsFile { round: number; at: string; outlook: Record<string, Outlook> }
let odds = load<OddsFile | null>('odds.json', null);
if (odds?.round !== round) odds = null;
if (ODDS_API_KEY && !started && (!odds || now - Date.parse(odds.at) > (first - now < 6 * HOUR ? 0.9 : 7.9) * HOUR)) {
  await attempt('Odds', async () => {
    const url = `https://api.the-odds-api.com/v4/sports/basketball_euroleague/odds/?regions=eu&markets=h2h,spreads,totals&oddsFormat=decimal&apiKey=${ODDS_API_KEY}`;
    const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw new Error(`status ${response.status}`);
    const read = readOdds((await response.json()) as any[], pairs);
    if (read.unknown.length) problems.push(`Odds: unknown clubs ${read.unknown.join(', ')}`);
    console.log(`Odds: ${Object.keys(read.outlook).length / 2} games, ${response.headers.get('x-requests-remaining')} credits left`);
    odds = { round, at: new Date(now).toISOString(), outlook: { ...odds?.outlook, ...read.outlook } };
    save('odds.json', odds);
  });
}
const outlook: Record<string, Outlook> = { ...estimate(history.games, round, pairs), ...odds?.outlook };

// The personal part: the user's team, the trades and the league.
interface Private { plan: ReturnType<typeof makePlan> | null; league: League | null; report?: Saved | null }
const sealed = load<any>('private.json', null);
const past: Private = (sealed && open(sealed, FEL_KEY)) ?? { plan: null, league: null };
const mine: Private = { ...past };

let cards: Card[] = [];
if (!started) {
  const { report: saved, problem } = await freshReport(past.report ?? null, now, first - now < 6 * HOUR ? 0.9 : 1.9, async () =>
    parseReport(await page('https://basketnews.com/news-212393-euroleague-injury-report-updated.html')));
  if (problem) problems.push(`BasketNews: ${problem}`);
  mine.report = saved;
  const report = saved?.rows;
  const article = await attempt('Basketball Sphere', async () =>
    parsePicks(await page('https://basketballsphere.com/en/euroleague-fantasy/feed/'), round));
  const find = finder(players);
  const notes = new Map((report ?? []).flatMap((r) => { const p = find(r.name); return p ? [[p.id, r] as const] : []; }));
  const picks = (article?.picks ?? []).map((p) => ({ ...p, id: (finder(players.filter((x) => x.pos === p.pos))(p.name) ?? find(p.name))?.id }));
  for (const p of picks) if (!p.id) console.warn('Basketball Sphere: no such player', p.name);

  cards = players.map(({ flagged, ...p }): Card => {
    const match = fixtures.find((m: any) => [m.home_team.abbreviation, m.away_team.abbreviation].includes(p.club));
    const home = match?.home_team.abbreviation === p.club;
    const look = match ? outlook[p.club] : null;
    // When the report cannot be read, the last known chance is better than none.
    const plays = report ? chance(flagged, notes.get(p.id) ?? null) : flagged ? 0 : before?.injuries.find((i) => i.id === p.id)?.chance ?? 1;
    const f = form(history.points[p.id] ?? {}, round - 1);
    return {
      ...p, ...f, chance: plays, points: project({ ...p, chance: plays }, history, round, look),
      opponent: (home ? match?.away_team : match?.home_team)?.abbreviation ?? '–', home, win: look?.win ?? 0, real: look?.real ?? false,
      sphere: article ? picks.some((x) => x.id === p.id) : old?.sphere?.picks.some((x) => x.card?.id === p.id) ?? false,
    };
  });
  const card = new Map(cards.map((c) => [c.id, c]));

  const hurt = cards.filter((c) => c.chance < 1 && ((c.season ?? 0) >= 8 || c.popularity >= 3)).sort((a, b) => b.popularity - a.popularity || (b.season ?? 0) - (a.season ?? 0));
  const known = load<Record<string, string>>('sr.json', {});
  const words = await translate([...picks.map((p) => p.text), ...hurt.map((c) => notes.get(c.id)?.note ?? '')], known, GEMINI_API_KEY);
  if (words !== known) save('sr.json', words, 1);
  const sr = (text: string | undefined) => (text ? words[textId(text)] ?? null : null);

  const top = (a: Card[], n: number, by: (c: Card) => number) => [...a].sort((x, y) => by(y) - by(x)).slice(0, n);
  const field = cards.filter((c) => c.pos !== 'HC' && proven(c));
  const regular = field.filter((c) => Object.keys(history.points[c.id] ?? {}).length >= round / 3);
  const next: FelArticle = {
    season, round, deadline, updated: old?.updated ?? '', trades: trades.allowed, reportAt: saved?.at ?? null,
    injuries: hurt.map((c) => {
      const past = before?.injuries.find((i) => i.id === c.id);
      return {
        id: c.id, name: c.name, club: c.club, pos: c.pos, chance: c.chance, popularity: c.popularity, note: sr(notes.get(c.id)?.note),
        since: past && past.chance === c.chance ? past.since : before ? new Date(now).toISOString() : null,
      };
    }),
    matches: fixtures.map((m: any) => {
      const [h, a] = [m.home_team.abbreviation, m.away_team.abbreviation];
      const o = outlook[h];
      return {
        home: m.home_team.name, away: m.away_team.name, start: new Date(m.started_at).toISOString(), real: o.real, homeWin: o.win,
        homePrice: o.price, awayPrice: outlook[a].price, homePoints: o.own, awayPoints: o.opp,
      };
    }),
    coaches: top(cards.filter((c) => c.pos === 'HC'), 6, (c) => c.points),
    positions: (['G', 'F', 'C'] as const).map((pos) => ({
      pos,
      best: top(field.filter((c) => c.pos === pos), 6, (c) => c.points),
      cheap: top(field.filter((c) => c.pos === pos && c.price < 8), 4, (c) => c.points),
    })),
    form: { last5: top(regular, 8, (c) => c.last5 ?? 0), last10: top(regular, 8, (c) => c.last10 ?? 0), season: top(regular, 8, (c) => c.season ?? 0) },
    sphere: article ? { url: article.url, picks: picks.map((p) => ({ name: p.name, pos: p.pos, card: card.get(p.id ?? -1) ?? null, text: sr(p.text) })) }
      : old?.sphere ?? null,
  };
  // Written at least daily, so the time on the page shows that the data was checked.
  if (!same(next, old) || now - Date.parse(next.updated) > 12 * HOUR) save(file, { ...next, updated: new Date(now).toISOString() }, 1);
}

await attempt('League', async () => {
  const seen = started ? round : finished;
  const standings: any[] = await api.one(`tournaments/${LEAGUE}/standings`);
  const teams: League['teams'] = [];
  for (const t of standings) {
    const kept = past.league?.round === seen && !started ? past.league.teams.find((x) => x.id === t.id)?.team : null;
    let team = kept?.[0]?.jersey ? kept : null;
    if (!team) {
      try {
        const own = t.id === me.id;
        const roster = await api.one(`fantasy-teams/${t.id}/matchdays/${matchdayId(seen)}/roster${own ? '' : '/preview'}`);
        team = [...roster.players].sort((a: any, b: any) => a.court_position - b.court_position).map((p: any) => ({
          name: fullName(p), pos: POS[p.position.name], club: p.team.abbreviation, credits: p.quotation, points: p.pts,
          bench: p.court_position >= 7 && p.court_position <= 10, sixth: p.court_position === 6, captain: p.is_captain, ...kit(p),
        }));
      } catch (e) {
        if (!(e instanceof Hidden)) throw e;
      }
    }
    teams.push({ id: t.id, name: t.name, position: t.position, total: t.total_pts, last: t.matchday_pts, me: t.id === me.id, value: team && teamValue(team, players), team });
  }
  mine.league = { round: seen, teams };
});

if (!started) {
  await attempt('Plan', async () => {
    const roster = await api.one(`fantasy-teams/${me.id}/matchdays/${current.id}/roster`);
    const order = [...roster.players].sort((a: any, b: any) => a.court_position - b.court_position);
    const squad = order.map((p: any) => {
      const c = cards.find((x) => x.id === p.id);
      if (!c) throw new Error('A player of the squad is not on the list');
      return c;
    });
    const position = mine.league?.teams.find((t) => t.me)?.position ?? 0;
    const names = new Map(cards.map((c) => [`${c.name}|${c.club}`, c.id]));
    const ahead = (mine.league?.teams ?? []).filter((t) => t.position < position && t.team)
      .map((t) => t.team!.flatMap((p) => names.get(`${p.name}|${p.club}`) ?? []));
    mine.plan = makePlan({
      round, deadline, credits: myTeam.credits, limit: trades.left,
      squad, bench: order.filter((p: any) => p.court_position >= 7 && p.court_position <= 10).map((p: any) => p.id), market: cards, ahead,
    });
  });
}
if (!same(mine, past)) save('private.json', seal(mine, FEL_KEY));

console.log(`EuroLeague: round ${round}${started ? ' in progress' : ''}, ${mine.plan?.app.moves.length ?? 0} trades, ${mine.league?.teams.filter((t) => t.team).length ?? 0} teams`);
if (problems.length) { console.error(problems.join('\n')); process.exitCode = 1; }
