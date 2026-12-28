import { fetchBootstrap } from '../src/lib/fpl.ts';
import { readVideo } from '../src/lib/gemini.ts';
import { runUpdate } from '../src/lib/update.ts';
import { fetchFeed } from '../src/lib/youtube.ts';

const key = process.env.GEMINI_API_KEY;
if (!key) throw new Error('GEMINI_API_KEY is not set');

const result = await runUpdate({
  feed: () => fetchFeed(),
  bootstrap: fetchBootstrap,
  read: (id, names, reading) => readVideo(id, names, key, reading),
  now: () => new Date(),
  dir: 'content',
});
console.log(`Result: ${result}`);
if (result === 'rejected') process.exitCode = 1;
