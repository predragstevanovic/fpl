const CHANNEL = 'UCweDAlFm2LnVcOqaFU4_AGA';
const FEED = `https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL}`;
const PAGE = `https://www.youtube.com/channel/${CHANNEL}/videos`;
const RETRIES = 3;
const PAUSE = 60_000;

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

async function getText(url: string): Promise<string> {
  // The cookie answers the consent page, which would come instead of the channel in Europe.
  const headers = { 'accept-language': 'en', cookie: 'SOCS=CAI' };
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`${response.status} from ${url}`);
  return response.text();
}

const UNITS: Record<string, number> = { second: 1, minute: 60, hour: 3600, day: 86_400, week: 604_800, month: 2_592_000, year: 31_536_000 };

/** Every video with a known age in the data that YouTube puts in the channel page. "3 hours ago" gives the approximate time. */
export function pageVideos(html: string, now: Date): { id: string; title: string; publishedAt: string }[] {
  const json = html.match(/ytInitialData\s*=\s*(\{.*?\});\s*<\/script>/s)?.[1];
  if (!json) return [];
  const videos: ReturnType<typeof pageVideos> = [];
  const walk = (node: any) => {
    if (!node || typeof node !== 'object') return;
    const meta = node.lockupViewModel?.metadata?.lockupMetadataViewModel;
    const title = meta?.title?.content;
    const age = JSON.stringify(meta?.metadata ?? null).match(/"(?:Streamed )?(\d+) (second|minute|hour|day|week|month|year)s? ago"/);
    if (title && age) {
      const publishedAt = new Date(now.getTime() - Number(age[1]) * UNITS[age[2]] * 1000).toISOString();
      videos.push({ id: node.lockupViewModel.contentId, title, publishedAt });
    }
    Object.values(node).forEach(walk);
  };
  walk(JSON.parse(json));
  return videos;
}

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The channel page written as the RSS feed. It has no shorts. Pages of single videos are closed to GitHub's servers. */
async function feedFromPage(get: typeof getText, now: Date): Promise<string> {
  const videos = pageVideos(await get(PAGE), now);
  if (!videos.length) throw new Error('No videos on the channel page');
  return `<feed>${videos.map((v) =>
    `<entry><yt:videoId>${v.id}</yt:videoId><title>${escape(v.title)}</title><published>${v.publishedAt}</published></entry>`).join('')}</feed>`;
}

/** The channel's RSS feed. YouTube sometimes answers 503 for hours, so it is tried again and then the channel page is read. */
export async function fetchFeed(get = getText, pause = wait, now = new Date()): Promise<string> {
  let failure: unknown;
  for (let attempt = 0; attempt <= RETRIES; attempt++) {
    if (attempt) await pause(PAUSE);
    try {
      return await get(FEED);
    } catch (e) {
      failure = e;
    }
  }
  console.warn('RSS is not available, reading the channel page:', String(failure));
  return feedFromPage(get, now);
}
