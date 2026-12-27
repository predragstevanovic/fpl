import type { Card } from './plan.ts';
import type { Pos } from './team.ts';

export interface Injury { id: number; name: string; club: string; pos: Pos; chance: number; note: string | null; since: string | null; popularity: number }
export interface FelMatch {
  home: string; away: string; start: string; real: boolean;
  homeWin: number; homePrice: number | null; awayPrice: number | null; homePoints: number; awayPoints: number;
}
export interface FelArticle {
  season: string; round: number; deadline: string; updated: string; trades: number;
  injuries: Injury[]; matches: FelMatch[]; coaches: Card[];
  positions: { pos: Pos; best: Card[]; cheap: Card[] }[];
  form: { last5: Card[]; last10: Card[]; season: Card[] };
  sphere: { url: string; picks: { name: string; pos: Pos; card: Card | null; text: string | null }[] } | null;
}
export interface RivalPlayer { name: string; pos: string; club: string; credits: number; points: number; bench: boolean; captain: boolean }
export interface League {
  round: number;
  teams: { id: number; name: string; position: number; total: number; last: number; me: boolean; team: RivalPlayer[] | null }[];
}
