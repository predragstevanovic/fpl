import type { Article } from './types.ts';

const files = import.meta.glob<Article>('/content/articles/**/*.json', { eager: true, import: 'default' });

/** All articles, newest first. */
export const articles = Object.values(files).sort((a, b) => Date.parse(b.deadline) - Date.parse(a.deadline));
export const path = (a: Article) => `/gw/${a.season}/${a.gw}/`;
export const videoUrl = (a: Article) => `https://www.youtube.com/watch?v=${a.video.id}`;
