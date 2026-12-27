import type { FelArticle } from './types.ts';

const files = import.meta.glob<FelArticle>('/content/fel/articles/**/*.json', { eager: true, import: 'default' });
/** Every round, newest first. */
export const rounds = Object.values(files).sort((a, b) => Date.parse(b.deadline) - Date.parse(a.deadline));
export const roundPath = (a: FelArticle) => `/evroliga/kolo/${a.season}/${a.round}/`;
export const LABEL = { G: 'Bekovi', F: 'Krila', C: 'Centri', HC: 'Treneri' } as const;
export const chanceText = (c: number) => (c === 0 ? 'Ne igra' : c <= 0.25 ? 'Teško da igra' : c < 0.9 ? 'Upitan' : 'Verovatno igra');
export const percent = (n: number) => `${Math.round(n * 100)}%`;
