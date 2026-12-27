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
