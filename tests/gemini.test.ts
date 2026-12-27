import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { GeminiUnavailable, readVideo } from '../src/lib/gemini.ts';

const busy = () => Response.json({ error: { status: 'UNAVAILABLE' } }, { status: 503 });
const ok = () => Response.json({ candidates: [{ content: { parts: [{ text: '{"gameweek":17}' }] } }] });

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

test('waits and tries again when both models are busy', async () => {
  const fetch = vi.fn().mockImplementationOnce(busy).mockImplementationOnce(busy).mockImplementation(ok);
  vi.stubGlobal('fetch', fetch);
  const result = readVideo('x', [], 'k', 0);
  await vi.runAllTimersAsync();
  expect(await result).toEqual({ gameweek: 17 });
});

test('stops after a few rounds and never shows the key', async () => {
  vi.stubGlobal('fetch', vi.fn(busy));
  const result = readVideo('x', [], 'secret-key', 0).catch((e) => e);
  await vi.runAllTimersAsync();
  const error = await result;
  expect(error).toBeInstanceOf(GeminiUnavailable);
  expect(error.message).not.toContain('secret-key');
  expect(fetch).toHaveBeenCalledTimes(8);
});

test('does not repeat a request the service refuses', async () => {
  vi.stubGlobal('fetch', vi.fn(() => Response.json({ error: { status: 'INVALID_ARGUMENT' } }, { status: 400 })));
  const result = readVideo('x', [], 'k', 0).catch((e) => e);
  await vi.runAllTimersAsync();
  expect(await result).toBeInstanceOf(GeminiUnavailable);
  expect(fetch).toHaveBeenCalledTimes(2);
});
