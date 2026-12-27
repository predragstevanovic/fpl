// Four clubs. Club 1 attacks well, club 4 defends badly. Player ids: club * 10 + position.
export const teams = [1, 2, 3, 4].map((id) => ({ id, name: `T${id}`, short_name: `T${id}` }));
const elements = teams.flatMap((t) => [1, 2, 3, 4].map((pos) => ({
  id: t.id * 10 + pos, web_name: `P${t.id}${pos}`, element_type: pos, team: t.id, now_cost: 50, form: '1', total_points: 1,
  selected_by_percent: '1', status: 'a', news: '', chance_of_playing_next_round: null as number | null,
})));
const pairs = [[[1, 2], [3, 4]], [[3, 1], [4, 2]], [[1, 4], [2, 3]], [[2, 1], [4, 3]], [[1, 3], [2, 4]], [[4, 1], [3, 2]]];
export const fixtures = pairs.flatMap((round, i) => round.map(([h, a]) => ({ event: i + 1, team_h: h, team_a: a, team_h_difficulty: 3, team_a_difficulty: 3 })));
const attack: Record<number, number> = { 1: 2.4, 2: 1.2, 3: 1.2, 4: 1.2 };
const leak: Record<number, number> = { 1: 1, 2: 1, 3: 0.7, 4: 1.9 };
export const lives = new Map(pairs.map((round, i) => [i + 1, elements.map((e) => {
  const [h, a] = round.find((p) => p.includes(e.team))!;
  const xg = attack[e.team] * leak[h === e.team ? a : h];
  return { id: e.id, stats: {
    minutes: 90, starts: 1, bonus: 0, saves: 3, defensive_contribution: 0, total_points: 2,
    expected_goals: String(e.element_type === 4 ? xg * 0.7 : e.element_type === 3 ? xg * 0.3 : 0),
    expected_assists: String(e.element_type === 3 ? xg * 0.6 : 0),
  } };
})]));
export const boot = (change: Record<number, object> = {}) => ({ teams, elements: elements.map((e) => ({ ...e, ...change[e.id] })), events: [] });
