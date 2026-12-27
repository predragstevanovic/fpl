import { fetchBootstrap, fetchFeed } from '../src/lib/fpl.ts';
import { readVideo } from '../src/lib/gemini.ts';
import { runUpdate } from '../src/lib/update.ts';

const key = process.env.GEMINI_API_KEY;
if (!key) throw new Error('GEMINI_API_KEY is not set');

const result = await runUpdate({
  feed: fetchFeed,
  bootstrap: fetchBootstrap,
  read: (id, names) => readVideo(id, names, key),
  now: () => new Date(),
  dir: 'content',
});
console.log(`Result: ${result}`);
if (result === 'retry-later' || result === 'gave-up') process.exitCode = 1;
