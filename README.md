# FPL 100 eksperata

Kad kanal FPL Mate objavi video „100 Experts“, ovaj projekat sam objavi članak o transferima za to kolo.

- GitHub Actions proverava kanal na 15 minuta (`.github/workflows/update.yml`).
- Gemini čita video dva puta. Brojka oko koje se čitanja ne slažu se izostavlja.
- Imena, cene i statistika dolaze iz zvaničnog FPL API-ja.
- Članak se čuva u `content/articles`, a Vercel objavljuje sajt.

Stranica `/alternative/` poredi favorite eksperata sa igračima koje oni uglavnom nemaju. Prognoza poena
se računa iz xG, xA, minuta i rasporeda (`src/lib/project.ts`) i osvežava na oko 6 sati.

Sekcija „Čipovi“ daje predlog za čipove koji su ostali: igrači dolaze od eksperata, a kolo iz prognoze
poena. Potrošeni čipovi se čitaju iz FPL-a preko tajne `FPL_ENTRY_ID`; bez nje se prikazuju svi čipovi.

Dependabot sam ažurira biblioteke: kad testovi prođu, spaja svoj PR i Vercel objavljuje sajt. Ako testovi
padnu, PR ostaje otvoren.

Za aplikacije: `/feed.xml` (RSS), `/latest.json` i `/alternative.json`.

## Podešavanje na GitHubu

- Secret `GEMINI_API_KEY`
- Variables `GIT_NAME` i `GIT_EMAIL`

GitHub gasi zakazivanje posle 60 dana bez aktivnosti. Pred novu sezonu ga uključi u kartici Actions.

## Lokalno

```
npm install
npm test
npm run dev
node --env-file=.env.local scripts/update.ts
```
