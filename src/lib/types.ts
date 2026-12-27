import type { ChipAdvice } from './chips.ts';

export type Pos = 'GK' | 'DEF' | 'MID' | 'FWD';
export type VideoKind = 'long' | 'short';
export type Video = { id: string; title: string; publishedAt: string; gw: number; kind: VideoKind };
export type Done = { gw: number; kind: VideoKind } | null;

export type Player = {
  id: number; name: string; club: string; pos: Pos; price: number; form: number;
  points: number; ownership: number; status: string; news: string;
};

/** Exactly what Gemini read from the video, before any checking. */
export type Raw = {
  gameweek: number | null;
  transfersOut: { player: string; position?: string | null; count: number | null; ownersBefore: number | null; percentOfOwnersSelling: number | null }[];
  transfersIn: { player: string; position?: string | null; count: number | null; expertOwnershipAfterPercent: number | null }[];
  template: { player: string; position: string; ownershipPercent: number | null }[];
  captains: { player: string; percent: number | null }[];
  chips: { chip: string; percent: number | null }[];
  chipPlans?: { chip: string; gameweek: number | null; player: string | null; percent: number | null }[];
  recommended: { out: string; in: string; priority: string }[];
};

/** percent: for sales, share of owners selling; for buys, share of experts owning afterwards. */
export type Move = { player: Player; count: number | null; percent: number | null };
export type Priority = 'HIGH' | 'MEDIUM' | 'LOW';

export type Article = {
  season: string; gw: number; deadline: string; late: boolean; video: Video; createdAt: string;
  in: Move[]; out: Move[];
  template: { player: Player; percent: number | null }[];
  captains: { player: Player; percent: number }[];
  chips: { chip: string; percent: number }[];
  /** What the video says about a chip in a named gameweek. Missing in articles made before it was read. */
  chipPlans?: { chip: string; gw: number; player: Player | null; percent: number | null }[];
  recommended: { out: Player; in: Player; priority: Priority }[];
  deadlines: { gw: number; at: string }[];
  unmatched: string[];
  /** Kept from the last run before the deadline. */
  chipAdvice?: ChipAdvice;
  /** Only one reading was possible before the deadline. */
  unconfirmed?: boolean;
};
