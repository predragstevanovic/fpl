# FPL Expert Trends: dizajn

Datum: 2026-12-27. Status: čeka odobrenje.

## Namera

Čim kanal FPL Mate objavi video „100 Experts“ za novo kolo, sajt sam objavi članak na srpskom:
koga eksperti dovode i prodaju po pozicijama, sa brojkama, i koji se transferi preporučuju.
Vlasnik link sajta daje svojoj mobilnoj aplikaciji, koja ga obaveštava o novom članku.
Članak služi za odluku o transferima, pa mora da izađe pre deadline-a kola.

## Ciljevi

- Članak bez ručnog rada, obično u roku od sat vremena posle videa.
- Tabela DOVODE / PRODAJU za GK, DEF, MID, FWD, sa statistikom igrača.
- Potpuno besplatno.
- Stalna adresa koju aplikacija može da prati.

## Van obima

- Slanje obaveštenja (radi mobilna aplikacija), nalozi, komentari.
- Saveti za konkretan tim vlasnika.
- Objavljivanje celog transkripta: to je autorov sadržaj. Objavljuju se sažetak i link.

## Šta bi bio neuspeh

- Izmišljena ili pogrešna brojka. Bolje „nema podataka“ nego nagađanje.
- Članak posle deadline-a iako je video izašao na vreme.
- Privatni fajlovi (npr. FPL strategija) u javnom repou.

## Razmotreni pristupi

- **A. GitHub Actions + Gemini, sajt na Vercelu: IZABRANO (vlasnik).** Ne zavisi od računara; Gemini
  prima YouTube link direktno. Mana: javan repo; besplatan YouTube ulaz je „preview“.
- **B. Windows računar + YouTube titl.** Skidanje titla je isprobano, ali računar mora biti upaljen.
- **C. Samo Vercel.** Hobby cron radi najviše jednom dnevno, a YouTube možda blokira server.

## Tok

1. **Provera.** Zakazani GitHub workflow na 15 min, van punog sata. Čita RSS kanala
   `UCweDAlFm2LnVcOqaFU4_AGA`. Dozvoljen je i ručni start. Istovremeno radi najviše jedan.
2. **Prepoznavanje.** Dugi video: `GW<n> EXPERT Transfer Trends`. Shorts: `GW<n> Expert Trends`.
   Bez obzira na velika i mala slova. Obrađen video se ne obrađuje ponovo.
3. **Čitanje.** Gemini Flash (besplatni nivo) dobija YouTube link i vraća strukturisan JSON:
   kupovine, prodaje, vlasništvo, kapiteni, čipovi, preporučeni transferi sa prioritetom.
   Polje koje nije rečeno ni prikazano ostaje prazno.
4. **Provera podataka.** Kod povezuje imena sa zvaničnim FPL API-jem. Pozicija, klub, cena, forma, poeni,
   globalno vlasništvo i status povrede dolaze iz API-ja, nikad od Gemini-ja. Igrač bez pouzdanog
   poklapanja ne ulazi u tabelu i beleži se u logu. Nemoguće brojke (procenat van 0-100, više prodaja
   nego vlasnika) se odbacuju.
5. **Objava.** Članak se čuva kao JSON po sezoni i kolu, uz snimak statistike iz tog trenutka.
   Commit pokreće Vercel objavu.

Dugi video ima prednost. Ako za kolo postoji samo shorts, članak se pravi od njega sa oznakom
„skraćena verzija“ i zamenjuje kad se pojavi dugi video.

## Stranice

- `/` najnoviji članak: kolo, deadline po srpskom vremenu, glavna preporuka, kratak sažetak, tabela po
  pozicijama, statistika, kapiteni, čipovi, link ka videu. Ako je deadline tog kola prošao, piše da se
  čeka video za sledeće.
- `/gw/<sezona>/<n>` stalni link članka; `/arhiva` spisak.
- `/feed.xml` i `/latest.json` za aplikaciju.

**Izgled (zahtev vlasnika):** ultra moderan, u duhu FPL-a i fudbala, sa efektima koji ostavljaju bez daha.
Predlog: tamna noćna atmosfera stadiona pod reflektorima, igrači na 3D terenu po pozicijama, brojke koje
se odbrojavaju, animirani tokovi transfera (zeleno dolazi, crveno odlazi), odbrojavanje do deadline-a.
Efekti ne smeju da uspore telefon, sakriju brojke, niti da rade kad je uključeno smanjeno kretanje.
Bez zvaničnih logotipa Premijer lige i klubova.

Sadržaj je u samom HTML-u, da ga aplikacija pročita bez JavaScript-a. Dizajn je prvo za telefon.
Prazna pozicija prikazuje „Video ne navodi podatke“.

## Greške

- Neuspeh Gemini-ja ili FPL API-ja: ništa se ne objavljuje, sledeća provera pokušava ponovo.
  Workflow se označava kao neuspešan. Broj pokušaja po videu je ograničen zbog besplatne kvote.
- Video posle deadline-a: članak izlazi sa oznakom „posle roka“.
- GitHub gasi zakazivanje u javnom repou posle 60 dana bez aktivnosti, pa ga posle letnje pauze
  verovatno treba ručno uključiti.

## Bezbednost i identitet

- Gemini ključ je samo u GitHub Secrets. Workflow se ne pokreće na pull request.
- Svi commitovi, i automatski, koriste vlasnikov lični Git identitet, nikad službeni. Taj email je zato
  vidljiv u istoriji javnog repoa.
- Repo je samo folder `expert-trends`, ne nadređeni folder.

## Provera uspeha

Prvi korak je proba Gemini-ja na videu za GW17 (`Mc2aNDVfKMU`). Vrednosti poznate iz titlova:

- Prodaje: Jackson 37 od 63 vlasnika (59%), Tavernier 19, Evanilson 10.
- Kupovine: Thiago 44, João Pedro 10, Dango 8, Rogers 6.
- Kapiten: Haaland 76%, Thiago 16%, Bruno Fernandes 3%.

Ako se brojke ne poklope, gradnja staje i pristup se ponovo razmatra. Zatim GW17 postaje prvi članak,
a GW18 (deadline 2026-12-29 18:00 UTC) prva prava automatska objava, ako sve bude povezano na vreme.
Testovi pokrivaju prepoznavanje naslova, povezivanje imena, odbacivanje loših brojki i prednost dugog videa.

## Prepušteno graditelju

Alat za statički sajt, tačan Gemini Flash model, izgled, struktura fajlova, broj pokušaja.
