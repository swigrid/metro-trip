# Metro na výlete

**Hrať: <https://swigrid.github.io/metro-trip/>** (Safari na iPade, na šírku)

Detská 3D hra pre iPad. Elektrické metro jazdí samo cez osem svetov pod trolejovým vedením, cez mosty,
viadukty a tunely. Zberač na streche sa šmýka po drôte a občas preskočí iskra. Pred výhybkou pulzujú dva
veľké piktogramy a ťuknutím dieťa vyberie, kam metro pôjde. Bez ťuknutia ide rovno a ostane v tom istom
svete. V hre nie je ani jedno písmeno.

## Ako sa to hrá

- **Všetko ide samo.** Veľké červené tlačidlo metro zastaví, zelené ho pustí. Samo sa pohne po 3 sekundách.
- **Výhybka:** ťuknutie na piktogram iného sveta znamená odbočiť. Vybraná vetva koľají zožltne, výmena cvakne a
  šípka na stojane sa otočí.
- **Svety:** lúky s riekou, zasnežené hory s tunelmi, more s plážou a majákom, mesto v noci s nadzemnou traťou,
  púšť s ťavami a viaduktmi, džungľa, prístav s loďami a žeriavmi, dážď s dúhou. Hore vľavo sa rozsvieti každý
  objavený svet.
- **Stanice:** metro samo zastaví, otvorí dvere, ľudia vystúpia a nastúpia, zaznie gong (a hlásenie) a pokračuje.
- **Kamery** (dole vpravo): za vlakom, zboku, z kabíny a z výšky.
- **Súprava** (hore vpravo): zelená, žltá, červená alebo modrá.
- **Ťukanie:** vlak (húkačka a iskra), kravy, ovce, kačky, veterný mlyn, balóny, snehuliak, chata, srnky, loďky,
  maják, čajky, kraby, domy, autá, ohňostroj, kaktusy, ťavy, pyramída, papagáje, opice, žeriav, loď, remorkér,
  žaby, dáždniky, mraky a cestujúci.
- Zvuk sa zapne po prvom ťuknutí (pravidlo prehliadača).

## Pre rodiča

**Rodičovské menu** sa otvorí, keď **podržíš pravý horný roh obrazovky 3 sekundy** (objaví sa krúžok). V menu
nastavíš:

- **dĺžku hrania** (10, 15, 20 alebo 30 minút, prípadne bez limitu; predvolene 15 minút). Po uplynutí času metro
  dôjde do depa, zhasnú svetlá, zaznie uspávanka a obrazovka prejde do noci. Ďalšiu jazdu spustíš tlačidlom
  **Nový deň**,
- **hlasitosť** a **kvalitu grafiky**,
- **hlásenia staníc** nahraté tvojím hlasom, pre každý svet jedno, najviac 8 sekúnd. Nahrávky ostávajú len v
  iPade (IndexedDB), nikam sa neposielajú,
- **vymazanie objavených svetov**.

Hra si pamätá objavené svety, vybranú súpravu a nastavenia. Nepoužíva sieť, analytiku ani reklamy.

## Inštalácia na iPad

1. V Safari otvor <https://swigrid.github.io/metro-trip/>.
2. Ťukni na **Zdieľať** (štvorček so šípkou) → **Pridať na plochu** → **Pridať**. Na ploche pribudne ikona
   Metro.
3. Spusti hru z ikony na ploche, pobeží na celú obrazovku. Pri prvom spustení s internetom sa celá uloží do
   iPadu a potom ide aj bez internetu (napríklad v lietadle).
4. Novú verziu si hra stiahne sama pri ďalšom spustení s internetom.

### Riadený prístup (aby dieťa neodišlo z hry)

1. Nastavenia → Prístupnosť → **Riadený prístup** → zapnúť.
2. V časti **Nastavenia kódu** si nastav kód (prípadne Face ID alebo Touch ID).
3. Spusti hru z plochy a **trikrát stlač** horné (alebo domovské) tlačidlo → **Spustiť**.
4. Koniec: znova trikrát stlač tlačidlo, zadaj kód a ťukni na **Ukončiť**.

V možnostiach Riadeného prístupu môžeš vypnúť otáčanie obrazovky (hra je na šírku) a nastaviť aj časový limit
iPadu.

## Vývoj

Potrebné: Node.js 24 (`nvm use`).

```sh
npm ci
npm run dev          # vývojový server
npm run build        # produkčný build do dist/
npm run preview      # náhľad buildu (aj s offline service workerom)
npm run lint         # ESLint + Prettier
npm test             # vitest: trať, výhybky, svety, prechody, stanice, depo, ukladanie, nahrávky
npm run test:e2e     # Playwright vo WebKite s iPad rozlíšením (po npm run build)
npm run icons        # vygeneruje PNG ikony zo scripts/icon.svg
```

Nasadenie: workflow `Deploy (GitHub Pages)` po každom pushi do `main` zostaví hru s `BASE_PATH=/metro-trip/` a
nasadí ju na <https://swigrid.github.io/metro-trip/>. Build funguje aj na inom statickom hostingu; predvolená
relatívna cesta `./` funguje v koreni aj v podadresári, prípadne nastav `BASE_PATH`.

Ladenie: `?seed=123` zopakuje rovnakú trať, `?world=desert` začne v inom svete, `?nosw` vypne service worker,
`?e2e` zníži kvalitu pre testy. Stav hry je v `window.__metro.state`, pomocníci sú `__metro.warp(m)`,
`__metro.choose('turn')`, `__metro.camera('side')` a `__metro.endDay()`.

### Štruktúra

- `src/core`: čistá logika bez grafiky. Generovanie trate (`trackPlan`, `path`, `route`), pohyb vlaku a stanice
  (`trainSim`), trolejové vedenie (`catenary`), svety a prechody (`worlds`, `env`, `transition`), časovač
  (`session`) a ukladanie (`save`). Všetko je pokryté testami v `tests/`.
- `src/render`: Three.js grafika. Kusy trate sa stavajú postupne cez niekoľko snímok, aby výhybka nespôsobila
  zaseknutie. Statické veci každého kusa sú spojené do jednej geometrie s farbami vo vrcholoch.
- `src/audio`: zvuky syntetizované cez Web Audio a nahrávky hlásení.
- `src/ui`: piktogramové ovládanie, výber súpravy, rodičovské menu a noc v depe.

Výkon: rozlíšenie je obmedzené na 1,5× a automaticky klesá až na 1×, prípadne sa vypnú tiene, keď hra beží pod
50 fps. Na iPade sa to dá skontrolovať v rodičovskom menu v časti Grafika.
