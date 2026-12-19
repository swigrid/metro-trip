# Credits

Všetky 3D modely, ikony, piktogramy a zvuky v hre sú vlastné:

- **3D modely** (vlaky, zberače, trolejové vedenie, mosty, tunely, zvieratá, domy, rastliny) sú
  generované kódom v `src/render` z jednoduchých geometrických tvarov. Nepoužívajú sa žiadne
  externé modely ani textúry.
- **Piktogramy a ikona aplikácie** sú ručne písané SVG v `src/ui/icons.ts` a `scripts/icon.svg`, nálepky
  albumu v `src/ui/stickers.ts`.
- **Zvuky** sa syntetizujú za behu cez Web Audio API (`src/audio/audio.ts`). Jediné zvukové súbory sú
  anglické slová (nižšie). Hlásenia staníc si môže nahrať rodič, ukladajú sa len v zariadení.
- **Anglické slová** (`src/audio/voice/*.mp3`) sme vygenerovali sami offline modelom
  [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) v1.0 od hexgrad, hlas `bf_lily`. Model aj jeho
  hlasy majú licenciu [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0), ktorá šírenie vygenerovaného
  zvuku nijako neobmedzuje. Model sa do hry nebalí, je len v nástrojoch na generovanie.
- Súpravy metra sú vlastný dizajn. Farby (zelená, žltá, červená) sú inšpirované linkami pražského
  metra, bez log a bez kópie skutočných vozidiel.
- Veci hľadačky (traktor, orol, delfín, vrtuľník, džíp, slon, hydroplán, motýľ), návestidlá, veci na vlastnú
  stanicu (lavička, kvety, lampa, strom, mačka, pes) a kresby dielne sú vlastný dizajn z jednoduchých tvarov.
- Zvláštne súpravy z albumu (stará električka, snežný pluh, nočný vlak, dúhový vlak a štyri parné vlaky) sú
  vlastný dizajn z jednoduchých tvarov, bez kópie skutočných vozidiel.
- Parné vlaky (rušne, tendre a vozne) sú vlastný hračkársky dizajn z jednoduchých tvarov, bez kópie
  skutočných rušňov či postavičiek. Ich dym a para sú obláčiky generované kódom.
- Klaksóny metra, parné píšťaly a čuchtanie parných vlakov sú tiež syntetizované cez Web Audio API,
  bez nahrávok.

- **Vianočná krajina** je vlastný dizajn v nálade zasneženého Štedrého večera: Santa, sobi, elfovia, snehuliaci,
  ľadový medveď, darčeky, hračky, perníkové domčeky, Santova dielňa a vianočný expres sú postavené kódom z
  jednoduchých tvarov. Nekopíruje žiadny film, knihu, postavu ani značku: nie je v nej vlak, postavy, scény,
  piesne ani názov žiadnej rozprávky, žiadne nápisy, logá ani známe postavičky (napríklad soba s červeným nosom či
  snehuliaka z piesne). Vianočný expres je vlastný dizajn (čierna lokomotíva, nočne modré vozne), nie kópia
  vlaku z filmu ani skutočného rušňa.
- **Koledy** hrá hracia skrinka syntézou cez Web Audio (`src/audio/carols.ts`, vlastné spracovanie, žiadne
  nahrávky). Sú to len melódie voľné na použitie (public domain): Jingle Bells (James Lord Pierpont, 1857), We
  Wish You a Merry Christmas (tradičná anglická), Deck the Halls (tradičná waleská), O Christmas Tree /
  O Tannenbaum (tradičná nemecká). Rolničky, zvonček, vietor, rozbaľovanie darčekov a ďalšie zvuky sú tiež
  syntetizované, bez nahrávok.
- **Santovo „Ho ho ho!“** je nahraté tým istým modelom Kokoro-82M, hlasom `am_santa` (Apache-2.0, súčasť
  `voices-v1.0.bin`).

- **Veľké miesta svetov a členitá krajina** (viadukt nad údolím s vodopádom, slučka okolo štítu s mostom nad vlastnou
  traťou, lavínová galéria, útes s majákom, visutý most medzi mrakodrapmi, oceľový viadukt nad kaňonom, oblúkový most
  pred vodopádom a vodná clona, zdvíhací most s loďou, dúha s mlákami, kopce, štíty, stolové hory a terasy) sú vlastný
  dizajn postavený kódom z jednoduchých tvarov a výškových sietí (`src/render/scenic`, `src/render/terrain.ts`,
  `src/render/relief.ts`). Nie sú kópiou konkrétneho mosta, trate ani miesta; sú to bežné typy železničných stavieb a
  krajiny. Dutý rachot mosta, piskot kolies, hukot vodopádu, zosuv snehu, piesočná búrka, lodný roh majáka a zvonček
  zdvíhacieho mosta sú syntetizované cez Web Audio, bez nahrávok. Slová „Viaduct!“, „Waterfall!“, „A mountain“,
  „Round and round!“, „Lighthouse!“, „A canyon“, „A skyscraper“ a „A puddle“ sú nahraté tým istým modelom Kokoro-82M,
  hlasom `bf_lily`.

- **Ukážka realistickej krajiny** (<https://swigrid.github.io/metro-trip/ukazka-krajina/>, len v zostave
  `REAL=1`, pozri `docs/ukazka-krajina.md`): fotografické textúry skál, trávy, lesnej pôdy, snehu, piesku, pôdy,
  štrku, muriva, betónu, dosiek, bridlice, omietky a hliny sú fotoskeny z [Poly Haven](https://polyhaven.com) s
  licenciou [CC0](https://polyhaven.com/license) (voľné na akékoľvek použitie vrátane predaja, bez povinnosti uvádzať
  autora). Autori: Greg Zaal, Dario Barresi, James Ray Cock, Jenelle van Heerden, Rob Tuytel, Rico Cilliers, Amal
  Kumar, Dimitrios Savva, Charlotte Baglioni; zoznam súborov, odkazov a md5 je v `src/render/real/tex/SOURCES.json`.
  Výšková mapa hôr (vlastný šum a simulácia erózie, `scripts/real-heightmap.mjs`), textúra ihličia, stromy, vlak,
  stavby, portály tunelov, viadukty a dedinky sú vlastné, vytvorené kódom (kópie modelov v glTF v
  `docs/ukazka-krajina/modely/`).

## Knižnice

| Knižnica                                             | Licencia | Použitie                       |
| ---------------------------------------------------- | -------- | ------------------------------ |
| [three.js](https://threejs.org)                      | MIT      | 3D vykresľovanie               |
| [Vite](https://vite.dev)                             | MIT      | build                          |
| [vite-plugin-pwa](https://vite-pwa-org.netlify.app)  | MIT      | manifest a service worker      |
| [Workbox](https://developer.chrome.com/docs/workbox) | MIT      | offline cache (service worker) |

Vývojové nástroje (TypeScript, ESLint, Prettier, Vitest, Playwright) sa do hry nebalia. Na nahratie
anglických slov (`scripts/generate-voice.mjs`, mimo hry a mimo repa) slúžia
[kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) (MIT), [eSpeak NG](https://github.com/espeak-ng/espeak-ng)
(GPL-3.0, prevod textu na hlásky), [faster-whisper](https://github.com/SYSTRAN/faster-whisper) (MIT) s modelom
Whisper small.en (MIT) na výber najzrozumiteľnejšieho podania a [FFmpeg](https://ffmpeg.org) (LGPL/GPL) na mp3.
