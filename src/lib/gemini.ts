import { InvalidExtraction } from './article.ts';
import type { Raw } from './types.ts';

/** Gemini did not answer: quota, outage, or a video that cannot be watched yet. */
export class GeminiUnavailable extends Error {}

export const MODELS = ['gemini-3.8-flash', 'gemini-3.6-flash'];
const ROUNDS = 4;
const PAUSE = 45_000; // times the round number
const GIVE_UP = 10 * 60_000;
const API = 'https://generativelanguage.googleapis.com/v1beta/models';

const text = { type: 'STRING' };
const number = { type: 'NUMBER', nullable: true };
const position = { type: 'STRING', enum: ['GK', 'DEF', 'MID', 'FWD'] };
const list = (properties: Record<string, object>) => ({
  type: 'ARRAY',
  items: { type: 'OBJECT', properties, required: Object.keys(properties) },
});
const properties = {
  gameweek: number,
  transfersOut: list({ player: text, position: { ...position, nullable: true }, count: number, ownersBefore: number, percentOfOwnersSelling: number }),
  transfersIn: list({ player: text, position: { ...position, nullable: true }, count: number, expertOwnershipAfterPercent: number }),
  template: list({ player: text, position, ownershipPercent: number }),
  captains: list({ player: text, percent: number }),
  chips: list({ chip: text, percent: number }),
  chipPlans: list({ chip: text, gameweek: number, player: { ...text, nullable: true }, percent: number }),
  recommended: list({ out: text, in: text, priority: { type: 'STRING', enum: ['HIGH', 'MEDIUM', 'LOW'] } }),
};
const responseSchema = { type: 'OBJECT', properties, required: Object.keys(properties) };

const prompt = (names: string[]) => `This video reports what 100 FPL experts plan for a gameweek.
Extract every figure that is spoken or shown in the on-screen graphics.
Use null for anything that is not stated or shown. Never estimate or calculate.
Some numbers count up on screen: read the final value once it stops changing.
Include every player shown, goalkeepers too. "template" is the experts' most owned squad.
"chips" is the share of experts playing each chip in this gameweek, zeros too.
"chipPlans" is what the video says about a chip in one specific gameweek, this or a later one: the gameweek, the player for a Triple Captain, and the share of experts. Leave it empty if the video names none.
"recommended" is the list of approved transfers with their priority.
Spell each player as in this list when it is clearly that player; if none fits, write the name as you see it:
${names.join(', ')}`;

/** reading 0 and 1 start with different models, so their mistakes are independent. */
export async function readVideo(videoId: string, names: string[], key: string, reading: 0 | 1): Promise<Raw> {
  const body = JSON.stringify({
    contents: [{
      role: 'user',
      parts: [{
        fileData: { fileUri: `https://www.youtube.com/watch?v=${videoId}` },
        videoMetadata: { fps: 0.4 }, // graphics stay up for seconds; fewer, sharper frames read better
      }, { text: prompt(names) }],
    }],
    generationConfig: { mediaResolution: 'MEDIA_RESOLUTION_HIGH', responseMimeType: 'application/json', responseSchema },
  });

  const order = reading === 0 ? MODELS : [...MODELS].reverse();
  const deadline = Date.now() + GIVE_UP;
  let failures: string[] = [];
  for (let round = 0; round < ROUNDS; round++) {
    if (round) {
      if (Date.now() > deadline) break;
      await new Promise((resolve) => setTimeout(resolve, round * PAUSE));
    }
    failures = [];
    let busy = false;
    for (const model of order) {
      const result = await ask(model, body, key);
      if ('answer' in result) {
        if (failures.length) console.warn('Fell back after', failures.join('; '));
        return result.answer;
      }
      failures.push(`${model}: ${result.failure}`);
      busy ||= result.busy;
    }
    if (!busy) break;
  }
  throw new GeminiUnavailable(failures.join('; '));
}

export async function ask(model: string, body: string, key: string): Promise<{ answer: Raw } | { failure: string; busy: boolean }> {
  let response: Response;
  let data: any;
  try {
    response = await fetch(`${API}/${model}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body,
      signal: AbortSignal.timeout(280_000),
    });
    data = await response.json();
  } catch (e) {
    return { failure: (e as Error).name, busy: true };
  }
  if (!response.ok) {
    return { failure: `${response.status} ${data?.error?.status ?? ''}`, busy: response.status === 429 || response.status >= 500 };
  }
  console.log(`${model}: ${data.usageMetadata?.totalTokenCount ?? '?'} tokens`);
  const text = (data.candidates?.[0]?.content?.parts ?? [])
    .filter((p: any) => !p.thought).map((p: any) => p.text ?? '').join('');
  try {
    return { answer: JSON.parse(text) };
  } catch {
    throw new InvalidExtraction(`${model} did not return JSON`);
  }
}
