import type { Article } from './types.ts';
import type { Picks } from './picks.ts';

const files = import.meta.glob<Article>('/content/articles/**/*.json', { eager: true, import: 'default' });

/** All articles, newest first. */
export const articles = Object.values(files).sort((a, b) => Date.parse(b.deadline) - Date.parse(a.deadline));
export const path = (a: Article) => `/gw/${a.season}/${a.gw}/`;
export const videoUrl = (a: Article) => `https://www.youtube.com/watch?v=${a.video.id}`;

const picksFile = import.meta.glob<Picks>('/content/picks.json', { eager: true, import: 'default' });
/** Experts' favourites against the best alternatives for the next gameweek. */
export const picks: Picks | null = Object.values(picksFile)[0] ?? null;
