import { InvalidExtraction } from './article.ts';
import type { Raw } from './types.ts';

/** Gemini did not answer: quota, outage, or a video that cannot be watched yet. */
export class GeminiUnavailable extends Error {}

const MODELS = ['gemini-3.8-flash', 'gemini-3.6-flash'];
const API = 'https://generativelanguage.googleapis.com/v1beta/models';

const text = { type: 'STRING' };
const number = { type: 'NUMBER', nullable: true };
const list = (properties: Record<string, object>) => ({
  type: 'ARRAY',
  items: { type: 'OBJECT', properties, required: Object.keys(properties) },
});
const properties = {
  gameweek: number,
  transfersOut: list({ player: text, count: number, ownersBefore: number, percentOfOwnersSelling: number }),
  transfersIn: list({ player: text, count: number, expertOwnershipAfterPercent: number }),
  template: list({ player: text, position: { type: 'STRING', enum: ['GK', 'DEF', 'MID', 'FWD'] }, ownershipPercent: number }),
  captains: list({ player: text, percent: number }),
  chips: list({ chip: text, percent: number }),
  recommended: list({ out: text, in: text, priority: { type: 'STRING', enum: ['HIGH', 'MEDIUM', 'LOW'] } }),
};
const responseSchema = { type: 'OBJECT', properties, required: Object.keys(properties) };

const prompt = (names: string[]) => `This video reports what 100 FPL experts plan for a gameweek.
Extract every figure that is spoken or shown in the on-screen graphics.
Use null for anything that is not stated or shown. Never estimate or calculate.
Include every player shown, goalkeepers too. "template" is the experts' most owned squad.
"recommended" is the list of approved transfers with their priority.
Spell each player as in this list when it is clearly that player; if none fits, write the name as you see it:
${names.join(', ')}`;

export async function readVideo(videoId: string, names: string[], key: string): Promise<Raw> {
  const body = JSON.stringify({
    contents: [{
      role: 'user',
      parts: [{ fileData: { fileUri: `https://www.youtube.com/watch?v=${videoId}` } }, { text: prompt(names) }],
    }],
    generationConfig: { responseMimeType: 'application/json', responseSchema },
  });

  const failures: string[] = [];
  for (const model of MODELS) {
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
      failures.push(`${model}: ${(e as Error).name}`);
      continue;
    }
    if (!response.ok) {
      failures.push(`${model}: ${response.status} ${data?.error?.status ?? ''}`);
      continue;
    }
    if (failures.length) console.warn('Fell back after', failures.join('; '));
    console.log(`${model}: ${data.usageMetadata?.totalTokenCount ?? '?'} tokens`);
    const answer = (data.candidates?.[0]?.content?.parts ?? [])
      .filter((p: any) => !p.thought).map((p: any) => p.text ?? '').join('');
    try {
      return JSON.parse(answer);
    } catch {
      throw new InvalidExtraction(`${model} did not return JSON`);
    }
  }
  throw new GeminiUnavailable(failures.join('; '));
}
