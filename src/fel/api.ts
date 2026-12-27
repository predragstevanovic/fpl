const API = 'https://fantaking-api.dunkest.com/api/v1';
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class Hidden extends Error {}

/** Reads the official game. It only ever reads; the server allows five requests a second. */
export function game(token: string) {
  let next = 0;
  const read = async (path: string, tries = 4): Promise<any> => {
    const wait = next - Date.now();
    next = Math.max(next, Date.now()) + 260;
    if (wait > 0) await pause(wait);
    let response: Response;
    try {
      response = await fetch(`${API}/${path}`, {
        headers: { authorization: `Bearer ${token}`, accept: 'application/json' }, signal: AbortSignal.timeout(20_000),
      });
    } catch (e) {
      if (tries <= 1) throw e;
      await pause(2000);
      return read(path, tries - 1);
    }
    if ((response.status === 429 || response.status >= 500) && tries > 1) {
      await pause(Number(response.headers.get('retry-after') ?? 2) * 1000 + 300);
      return read(path, tries - 1);
    }
    if (response.status === 401) throw new Error('The game token has expired: sign in again and update FEL_TOKEN');
    if (response.status === 403) throw new Hidden(path.split('?')[0]);
    if (!response.ok) throw new Error(`${path.split('?')[0]}: ${response.status}`);
    return response.json();
  };
  return {
    one: async (path: string) => (await read(path)).data,
    pages: async (path: string, pick: (data: any) => any[]) => {
      const rows: any[] = [];
      for (let page = 1, last = 1; page <= last; page++) {
        const answer = await read(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
        rows.push(...pick(answer.data));
        last = answer.meta.last_page;
      }
      return rows;
    },
  };
}

export async function page(url: string): Promise<string> {
  const response = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`${new URL(url).host}: ${response.status}`);
  return response.text();
}
