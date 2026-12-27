import type { APIRoute } from 'astro';
import { picks } from '../lib/content.ts';

export const GET: APIRoute = () => Response.json(picks);
