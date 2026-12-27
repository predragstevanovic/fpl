import type { APIRoute } from 'astro';
import { roundPath, rounds } from '../fel/content.ts';

export const GET: APIRoute = ({ site }) => Response.json(rounds[0] ? { url: new URL(roundPath(rounds[0]), site).href, ...rounds[0] } : null);
