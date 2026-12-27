import { plain } from './html.ts';

export interface Report { name: string; status: string; note: string }

/** BasketNews' daily EuroLeague injury table. */
export function parseReport(html: string): Report[] {
  const report: Report[] = [];
  for (const [row] of html.matchAll(/<tr[\s\S]*?<\/tr>/g)) {
    const status = row.match(/player-status[^>]*>([^<]+)</)?.[1];
    const name = row.match(/href="\/players\/[^>]*>([^<]+)</)?.[1];
    if (!status || !name) continue;
    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => plain(m[1]));
    report.push({ name: plain(name), status: plain(status), note: cells.at(-1) ?? '' });
  }
  if (!report.length) throw new Error('The injury report has no rows; the page has probably changed');
  return report;
}

/** How likely a player is to play, from the game's own flag and the report. */
export function chance(flagged: boolean, report: Pick<Report, 'status' | 'note'> | null): number {
  if (flagged) return 0;
  if (!report) return 1;
  switch (report.status.toLowerCase()) {
    case 'out': return 0;
    case 'doubtful': return 0.25;
    case 'questionable': return 0.5;
    case 'probable': return 0.9;
    default: return /coach'?s decision/i.test(report.note.replace(/’/g, "'")) ? 1 : 0.6;
  }
}

export interface Saved { at: string; rows: Report[] }

/** Reads the report when it is `hours` old. A failed read is a problem only once the last good one is a day old. */
export async function freshReport(last: Saved | null, now: number, hours: number, read: () => Promise<Report[]>): Promise<{ report: Saved | null; problem: string | null }> {
  const age = last ? (now - Date.parse(last.at)) / 3_600_000 : Infinity;
  if (age < hours) return { report: last, problem: null };
  try {
    return { report: { at: new Date(now).toISOString(), rows: await read() }, problem: null };
  } catch (e) {
    const { message } = e as Error;
    console.warn(`Injury report: ${message}`);
    return { report: last, problem: age > 24 ? message : null };
  }
}
