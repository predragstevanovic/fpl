# FPL 100 eksperata

Kad kanal FPL Mate objavi video „100 Experts“, ovaj projekat sam objavi članak o transferima za to kolo.

- GitHub Actions proverava kanal na oko 30 minuta (`.github/workflows/update.yml`).
- Kad YouTube RSS ne radi, proba još 3 puta, pa čita stranicu kanala (`src/lib/youtube.ts`).
- Gemini čita video dva puta. Brojka oko koje se čitanja ne slažu se izostavlja.
- Imena, cene i statistika dolaze iz zvaničnog FPL API-ja.
- Članak se čuva u `content/articles`, a Vercel objavljuje sajt.

Stranica `/alternative/` poredi favorite eksperata sa igračima koje oni uglavnom nemaju. Prognoza poena
se računa iz xG, xA, minuta i rasporeda (`src/lib/project.ts`) i osvežava na oko 6 sati.

Sekcija „Čipovi“ daje predlog za čipove koji su ostali: igrači dolaze od eksperata, a kolo iz prognoze
poena. Potrošeni čipovi se čitaju iz FPL-a preko tajne `FPL_ENTRY_ID`; bez nje se prikazuju svi čipovi.

## Evroliga

`scripts/fel.ts` na oko 30 minuta osvežava `/evroliga/` iz zvanične igre EuroLeague Fantasy Challenge (samo čita):
povrede, kvote, formu (sezona, 10 i 5 kola), najbolje po pozicijama i preporuke sa Basketball Sphere.

- Prognoza: prvo kvote, zatim forma, pa povrede i redovnost (`src/fel/rate.ts`). Bez kvota koristi procenu iz rezultata.
- Broj dozvoljenih izmena se čita iz igre za svako kolo; kad su neograničene, igra vraća `null`.
- Lični deo (tim, izmene, liga) čuva se šifrovan u `content/fel/private.json`, jer je repozitorijum javan.

Za aplikaciju, uz zaglavlje `Authorization: Bearer <FEL_KEY>` ili `?key=`:
`/api/fel` (tim i izmene), `/api/fel?view=lineup` (postava i kapiten), `/api/fel?view=league` (tabela i svi timovi).
Bez ključa: `/evroliga.json`.

Secrets: `FEL_TOKEN` (prijava u igru), `FEL_KEY`, `ODDS_API_KEY` (the-odds-api.com, besplatno). Ako `FEL_TOKEN` istekne,
proces pada sa porukom da treba nova prijava.

Stranica `/liga/` prikazuje privatne FPL lige do 50 učesnika sa vrednošću timova (`scripts/rivals.ts`), uz isti ključ `FEL_KEY`.
Za aplikaciju: `/api/fpl` (lige i vrednosti) i `/api/fpl?team=ID` (sastav).

Dependabot sam ažurira biblioteke: kad testovi prođu, spaja svoj PR i Vercel objavljuje sajt. Ako testovi
padnu, PR ostaje otvoren.

Za aplikacije: `/feed.xml` (RSS), `/latest.json` i `/alternative.json`.

## Podešavanje na GitHubu

- Secret `GEMINI_API_KEY`
- Variables `GIT_NAME` i `GIT_EMAIL`

Osvežavanje pokreće `okidac.yml`: čeka 30 minuta u okruženju `pauza`, pokrene `update.yml` i sebe ponovo.
Ako lanac stane, pokreni „Okidač“ ručno u kartici Actions.

GitHub gasi zakazivanje posle 60 dana bez aktivnosti. Pred novu sezonu ga uključi u kartici Actions.

## Lokalno

```
npm install
npm test
npm run dev
node --env-file=.env.local scripts/update.ts
```
