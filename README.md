# Metro na výlete

Detská 3D hra pre iPad: elektrické metro jazdí samo cez rôzne svety, pod trolejovým vedením, cez mosty
a tunely. Pred výhybkou pulzujú dva veľké piktogramy; ťuknutím dieťa vyberie, kam metro pôjde. Bez
ťuknutia ide rovno a ostane v tom istom svete. V hre nie je ani jedno písmeno.

## Ako sa to hrá

- Metro ide samo. Veľké červené tlačidlo ho zastaví, zelené ho pustí; samo sa pohne po 3 sekundách.
- Pred výhybkou: ťuknutie na piktogram iného sveta = odbočí. Vybraná vetva koľají zožltne.
- Hore vľavo sa rozsvieti každý objavený svet.
- Dole vpravo sú 4 kamery: za vlakom, zboku, z kabíny, z výšky.
- Ťukať sa dá na vlak (húkačka a iskra), kravy, kačky, snehuliaka, chatu, loďky, maják, domy a autá.
- Zvuk sa zapne po prvom ťuknutí (pravidlo prehliadača).

## Inštalácia na iPad

1. Otvor adresu hry v Safari.
2. Zdieľať → **Pridať na plochu**. Hra sa spúšťa na celú obrazovku a funguje aj bez internetu.
3. Prvé spustenie urob s internetom, hra sa pritom celá uloží do iPadu.

### Riadený prístup (aby dieťa neodišlo z hry)

1. Nastavenia → Prístupnosť → **Riadený prístup** → zapnúť.
2. V časti **Nastavenia kódu** si nastav kód (prípadne Face ID / Touch ID).
3. Spusti hru z plochy a **trikrát stlač** horné (alebo domovské) tlačidlo → **Spustiť**.
4. Koniec: znova trikrát stlač tlačidlo, zadaj kód a ťukni na **Ukončiť**.

V Riadenom prístupe môžeš v Možnostiach vypnúť aj otáčanie obrazovky a nastaviť časový limit.

## Vývoj

Potrebné: Node.js 24 (`nvm use`).

```sh
npm ci
npm run dev          # vývojový server
npm run build        # produkčný build do dist/
npm run preview      # náhľad buildu (aj s offline service workerom)
npm run lint         # ESLint + Prettier
npm test             # vitest (logika trate, výhybiek, svetov, ukladania)
npm run test:e2e     # Playwright vo WebKite s iPad rozlíšením
```

Build funguje na akomkoľvek statickom hostingu. Pre podadresár nastav `BASE_PATH`, napríklad
`BASE_PATH=/metro-na-vylete/ npm run build`. Predvolená relatívna cesta `./` funguje v koreni aj v
podadresári.

Ladenie: `?seed=123` zopakuje rovnakú trať, `?nosw` vypne service worker, `?e2e` zníži kvalitu pre testy.
Stav hry je v konzole v `window.__metro.state`.

Štruktúra: `src/core` je čistá logika bez grafiky (trať, výhybky, pohyb vlaku, svety, ukladanie) a je
pokrytá testami v `tests/`. `src/render` je Three.js grafika, `src/audio` zvuky syntetizované cez Web
Audio, `src/ui` piktogramové ovládanie.
