const CHANNEL = 'UCweDAlFm2LnVcOqaFU4_AGA';

async function get(url: string): Promise<Response> {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`${response.status} from ${url}`);
  return response;
}

export const fetchFeed = async () =>
  (await get(`https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL}`)).text();

export const fetchBootstrap = async (): Promise<any> =>
  (await get('https://fantasy.premierleague.com/api/bootstrap-static/')).json();

const API = 'https://fantasy.premierleague.com/api';
export const fetchFixtures = async (): Promise<any[]> => (await get(`${API}/fixtures/`)).json();

/** Player stats of every gameweek in which all matches are over. */
export async function fetchLives(fixtures: any[]): Promise<Map<number, any[]>> {
  const gws = [...new Set(fixtures.map((f) => f.event).filter(Boolean))].sort((a, b) => a - b)
    .filter((g) => fixtures.filter((f) => f.event === g).every((f) => f.finished || f.finished_provisional));
  const lives = new Map<number, any[]>();
  for (const g of gws) lives.set(g, (await (await get(`${API}/event/${g}/live/`)).json()).elements);
  return lives;
}
