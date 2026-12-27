# FPL Expert Trends Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A site that publishes a Serbian article by itself for each FPL Mate "100 Experts" video, before the gameweek deadline.

**Architecture:** A scheduled GitHub workflow runs a Node pipeline: channel RSS → Gemini reads the YouTube URL → names and stats checked against the FPL API → article JSON committed. Vercel rebuilds a static Astro site from the JSON. Nothing at runtime depends on Claude.

**Tech Stack:** Node 22 (runs `.ts` directly), TypeScript, Astro 7, Vitest 5, plain CSS and JS for effects.

**Spec:** `docs/superpowers/specs/2026-12-27-expert-trends-design.md`

## Global Constraints

- Channel `UCweDAlFm2LnVcOqaFU4_AGA`; model `gemini-3.8-flash`, fallback `gemini-3.6-flash`. Free tier only.
- Never invent a figure. A missing one is `null` and renders as `–`; an empty position renders `Video ne navodi podatke`.
- Position, club, price, form, points, ownership and injury status come only from the FPL API.
- UI text is Serbian (latin). Times are in `Europe/Belgrade`.
- All article text is in the HTML without JavaScript. Effects are off under `prefers-reduced-motion`.
- No Premier League or club logos. No full transcript.
- The key is read only from `GEMINI_API_KEY` and is never logged.
- Every commit uses the owner's personal identity. Repo root is `expert-trends`, never its parent.
- No push until the owner confirms their email may be visible in public history.

## Review Focus

- Two players share a name (Cole and Alex Palmer): pick the plausible one or omit, never guess. (Task 2)
- Gemini misreads a name ("Gnoli" for Groß, seen in the probe): omit and log, never publish. (Tasks 2, 3)
- A listed video is not watchable yet (premiere): retry later without using up attempts. (Task 4)
- A figure is absent: `–`, never `0`. (Task 5)
- Winter and summer time: the deadline is right in both. (Task 5)

## Files

- `src/lib/types.ts` shared types; `videos.ts` feed and selection; `players.ts` name matching;
  `article.ts` validation and assembly; `gemini.ts`, `fpl.ts` clients; `format.ts` Serbian text and dates
- `scripts/update.ts` pipeline entry
- `content/articles/<season>/gw<n>.json`, `content/state.json`
- `src/pages/`, `src/components/`, `src/styles/`, `src/scripts/effects.ts`
- `tests/`, `.github/workflows/update.yml`

---

### Task 1: Repo and video selection

**Files:** Create `package.json`, `tsconfig.json`, `src/lib/types.ts`, `src/lib/videos.ts`, `tests/videos.test.ts`, `tests/fixtures/feed.xml` (real feed saved 2026-12-27)

**Produces:**
```ts
type Video = { id: string; title: string; publishedAt: string; gw: number; kind: 'long' | 'short' }
type Done = { gw: number; kind: 'long' | 'short' } | null   // newest article
parseFeed(xml: string): Video[]                 // only matching titles
selectVideo(videos: Video[], done: Done): Video | null
```

- [ ] **Step 1:** `git init -b main` in `expert-trends`. Set the repo-local personal identity and copy the `pre-commit` and `pre-push` hooks from `distributed tnt/.git/hooks/`. Verify `git config user.email` is the personal address and `git check-ignore .env.local` prints the file.
- [ ] **Step 2: Failing tests**
  - `parseFeed(fixture)` ids equal `['8hTsPPexlQY','Mc2aNDVfKMU','eT8-_uRLJnk','V7HUmDmVhH8']`, kinds `short,long,short,long`; "TRANSFER TIPS" titles are excluded.
  - `selectVideo(all, null).id === 'Mc2aNDVfKMU'` (highest gw, long first).
  - done `{17,'short'}` → `Mc2aNDVfKMU`; done `{17,'long'}` → `null`; done `{16,'long'}` with only the GW17 short → the short.
- [ ] **Step 3:** Run `npx vitest run`; expect FAIL. Implement with case-insensitive `/GW\s*(\d+)\s+EXPERT Transfer Trends/` and `/GW\s*(\d+)\s+Expert Trends/`. Decode XML entities.
- [ ] **Step 4:** Tests PASS. Commit `feat: detect expert videos`.

### Task 2: Player matching

**Files:** Create `src/lib/players.ts`, `tests/players.test.ts`, `tests/fixtures/fpl.json` (bootstrap trimmed to events, teams, elements)

**Produces:**
```ts
type Pos = 'GK' | 'DEF' | 'MID' | 'FWD'
type Player = { id: number; name: string; club: string; pos: Pos; price: number; form: number;
  points: number; ownership: number; status: string; news: string }
toPlayers(bootstrap: unknown): Player[]          // price = now_cost / 10
matchPlayer(raw: string, players: Player[], pos?: Pos): Player | null
```

- [ ] **Step 1: Failing tests:** `Muharemovic`→334, `João Pedro`→165, `O.Dango`→95, `Gross`→Groß, `Palmer`→154 (MID), `Palmer` with `GK`→301, `Gnoli`→`null`, empty string→`null`; two equal-ownership namesakes→`null`.
- [ ] **Step 2:** Implement: exact match on normalised web name (`ß→ss`, `ø→o`, strip accents and punctuation). Several matches: filter by `pos`, then accept the top one only if its ownership is at least 3× the next. No fuzzy matching.
- [ ] **Step 3:** Tests PASS. Commit `feat: match players to FPL data`.

### Task 3: Validation and article assembly

**Files:** Create `src/lib/article.ts`, `tests/article.test.ts`, `tests/fixtures/gw17.json` (saved probe output)

**Consumes:** `Video`, `Player`, `matchPlayer`

**Produces:**
```ts
type Raw  // shape of fixtures/gw17.json: gameweek, transfersOut, transfersIn, template, captains, chips, recommended
type Move = { player: Player; count: number | null; percent: number | null } // OUT: % of owners selling; IN: % of experts owning after
type Article = { season: string; gw: number; deadline: string; late: boolean; video: Video; createdAt: string;
  in: Move[]; out: Move[]; template: { player: Player; percent: number | null }[];
  captains: { player: Player; percent: number }[]; chips: { chip: string; percent: number }[];
  recommended: { out: Player; in: Player; priority: 'HIGH' | 'MEDIUM' | 'LOW' }[];
  deadlines: { gw: number; at: string }[]; unmatched: string[] }
buildArticle(raw: Raw, video: Video, bootstrap: unknown, now: Date): Article  // throws InvalidExtraction
```

- [ ] **Step 1: Failing tests**
  - GW17 fixture: season `2026-27`, `late` false; Jackson out 37/59, Tavernier 19, Evanilson 10; Thiago in 44/53, João Pedro 10, Dango 8, Rogers 6; captains Haaland 76, Thiago 16, B.Fernandes 3; first recommendation N.Jackson→Thiago; `unmatched` equals `['Gnoli']`.
  - `raw.gameweek` 16 for a GW17 video throws. A long video with under 3 matched moves in either direction throws; a short needs 1.
  - Count 140, percent -5, or count above `ownersBefore`: that figure becomes `null`; a row with no figure left is dropped.
  - Video published after the deadline: `late` true.
- [ ] **Step 2:** Implement. Season comes from the year of the GW1 deadline. Sort moves by count descending.
- [ ] **Step 3:** Tests PASS. Commit `feat: build validated articles`.

### Task 4: Clients and pipeline

**Files:** Create `src/lib/gemini.ts`, `src/lib/fpl.ts`, `scripts/update.ts`, `tests/update.test.ts`

**Produces:**
```ts
readVideo(videoId: string, names: string[], key: string): Promise<Raw>  // throws GeminiUnavailable on any HTTP error
runUpdate(deps: { feed; bootstrap; read; now; dir }): Promise<'published' | 'nothing' | 'retry-later' | 'gave-up'>
```

- [ ] **Step 1: Failing tests** with fake deps and a temp dir: publishes GW17 to the right path; a second run returns `nothing` without calling `read`; `GeminiUnavailable` → `retry-later` with attempts unchanged; `InvalidExtraction` raises attempts in `state.json`; after 6 attempts `gave-up` without calling `read`; a long video overwrites the short's article.
- [ ] **Step 2:** Implement. Prompt: extract every spoken or on-screen figure, null when absent, never estimate. Pass the web names of players owned by at least 1% as the preferred spelling, and say to return the text as seen if none fits. Response schema matches `Raw`. The CLI exits 1 on `retry-later`, `gave-up`, or an invalid extraction, after writing state.
- [ ] **Step 3:** Tests PASS. Run `node --env-file=.env.local scripts/update.ts` for real; the GW17 article must hold the Task 3 values. **If they differ, stop and tell the owner.** Check whether Groß now matches.
- [ ] **Step 4:** Commit `feat: publish articles from new videos`.

### Task 5: Pages and feeds

**Files:** Create `astro.config.mjs`, `src/lib/format.ts`, `src/pages/index.astro`, `src/pages/gw/[season]/[gw].astro`, `src/pages/arhiva.astro`, `src/pages/feed.xml.ts`, `src/pages/latest.json.ts`, `src/components/Article.astro`, `tests/format.test.ts`, `tests/site.test.ts`

**Consumes:** `Article`

**Produces:** `formatDeadline(iso: string): string`, `figure(n: number | null, suffix?: string): string`, `summary(a: Article): string` (template text from figures, no AI)

- [ ] **Step 1: Failing tests**
  - `formatDeadline('2026-12-29T18:00:00Z')` contains `29.12.` and `19:00`; `'2027-05-01T10:00:00Z'` contains `12:00`.
  - `figure(null)` is `–`; `figure(0, '%')` is `0%`.
  - After `astro build`, `dist/index.html` with scripts stripped contains `Jackson`, `37`, `59%`, `Thiago`, `44`, `Haaland`, `76%`, `Video ne navodi podatke`, and the video link; `feed.xml` has one item per article with a stable guid; `latest.json` has `gw: 17`, the recommendations and the article URL.
- [ ] **Step 2:** Implement in the spec's page order. Labels: `skraćena verzija` for shorts, `posle roka` when late. When the deadline has passed, a script shows the next gameweek from `deadlines` with `čeka se video`. GK rows also show expert ownership from `template`.
- [ ] **Step 3:** Tests PASS. Commit `feat: article pages and feeds`.

### Task 6: Visual design and effects

**Files:** Create `src/styles/global.css`, `src/scripts/effects.ts`, `src/components/{Hero,Pitch,TransferFlow,Captains}.astro`

- [ ] **Step 1:** Build the look: near-black night stadium, moving floodlight beams, electric green for in, hot red for out, large condensed numerals.
  - Hero: main transfer as two player cards with a particle stream from red to green, and a live countdown.
  - Pitch: CSS 3D perspective with the experts' template by position, tilting with pointer or scroll.
  - Numbers count up and bars grow on entering view. The HTML already holds the final values.
- [ ] **Step 2:** Under `prefers-reduced-motion` nothing moves. Canvas pauses when off screen. JS under 40 KB gzipped.
- [ ] **Step 3:** Run the site and check screenshots at 390 px and 1440 px: no horizontal scroll, no cut-off names, all figures readable, no console errors. Site tests still PASS. Show the owner the screenshots.
- [ ] **Step 4:** Commit `feat: stadium night design`.

### Task 7: Automation and launch

**Files:** Create `.github/workflows/update.yml`, `README.md`

- [ ] **Step 1:** Workflow: cron `7,22,37,52 * * * *` and `workflow_dispatch` only; `permissions: contents: write`; one concurrency group without cancelling; Node 22; `npm ci`; tests; `scripts/update.ts`; commit and push `content/` when changed, also after a failed update. Identity comes from repository variables `GIT_NAME` and `GIT_EMAIL`; the key from secret `GEMINI_API_KEY`.
- [ ] **Step 2:** **Owner gate:** owner confirms the visible email, creates the public repo, and adds the secret and variables.
- [ ] **Step 3:** Check authorship with `git log --format='%an <%ae>'` and that no tracked file contains the key. Push.
- [ ] **Step 4:** Import the repo into the owner's personal Vercel account. Confirm the live `/`, `/latest.json` and `/feed.xml` return 200 with GW17.
- [ ] **Step 5:** Start the workflow by hand. Expect success and `nothing`, or a GW18 article if the video is out. Confirm a scheduled run also happens. Give the owner the link.
