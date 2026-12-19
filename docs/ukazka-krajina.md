# Ukážka realistickej krajiny (hory a púšť)

**Adresa:** <https://swigrid.github.io/metro-trip/ukazka-krajina/> (Safari na iPade aj iPhone).

Ukážka toho, ako by mohla vyzerať krajina hry v realistickom štýle: dva svety, **Hory** a **Púšť**, spolu s vlakom,
koľajami, trolejou a stavbami pri trati. Je to tá istá hra (rovnaká trať, výhybky, stanice, dvere, hlas, ťukanie,
ovládač), len inak nakreslená. Do hry dieťaťa (<https://swigrid.github.io/metro-trip/>) ani do náhľadu `/preview/`
nejde nič; kým to Roman neschváli, je to len ukážka.

## Ako ju spustiť

- Na začiatku sú **dva veľké obrázky**: hory a púšť. Ťuknutie (alebo ovládač: doľava či doprava a spodné tlačidlo)
  spustí jazdu rovno v tom svete, v režime Výlet. Keď nikto nevyberá, po 25 sekundách sa spustí ten so žltým krúžkom.
- Ostatné svety (do ktorých vedú výhybky) majú pôvodný vzhľad.
- `?stary` za adresou ukáže pôvodný vzhľad v tej istej zostave (rovnaká trať aj miesta), na porovnanie.
- `?fps` ukáže dole snímky za sekundu a rozlíšenie (na kontrolu na zariadení).
- `?world=desert` spustí rovno púšť bez obrázkov, `?seed=5` zopakuje rovnakú trať (ako v hre).
- Má vlastné uloženie (`localStorage` kľúč `metro-na-vylete-krajina:v1`, IndexedDB `metro-na-vylete-krajina`),
  vlastný service worker len nad svojím priečinkom a vlastnú cache. Na plochu sa pridá ako „Metro krajina“.

## Ako sa nasadzuje

GitHub Pages má jeden web a nasadzovať smie len vetva `main`. Workflow `Deploy (GitHub Pages)` na `main` zostaví hru
z `main`, náhľad z vetvy `preview` a túto ukážku z vetvy **`ukazka-krajina`** (`REAL=1
BASE_PATH=/metro-trip/ukazka-krajina/ npm run build`) do priečinka `ukazka-krajina/`. Push do vetvy
`ukazka-krajina` spustí workflow `Landscape preview` (lint, testy, build) a ten spustí nasadenie na `main`.
Service worker hry má `/ukazka-krajina/` v zozname stránok, ktoré nechá sieti (ako `/preview/`), takže
nainštalovaná hra nikdy neodpovie namiesto ukážky. Na `main` je len táto zmena nasadzovania (commit `fac2ae0`);
kód hry je nezmenený (po nasadení má hra stále ten istý balík `index-CuHtoXbW.js`, náhľad `index-BbehMuxr.js`).

Zdrojový kód ukážky je vo vetve `swigrid/realistic-mountains-desert-preview` (do `ukazka-krajina` sa pushuje tá
istá história). Po schválení by sa zlúčila do `main` ako ďalšia verzia hry (pozri Čo ďalej).

## Čo je v nej nové

Všetko je v `src/render/real/` a zapína sa len v zostave `REAL=1` a len v horách a púšti (`flags.ts`).

- **Krajina všade, nie rovina s kopcami** (`field.ts`, `glsl.ts`, `terrain.ts`, `segments.ts`). Každé miesto má
  výšku z jednej funkcie, ktorú počíta grafická karta aj procesor rovnako:
  - ďaleko od trate je to dlaždica erodovaných hôr 2 × 2 km (`data/relief.r16`, vlastná, pozri nižšie) na svahu,
    ktorý vľavo od trate stúpa do hôr a vpravo klesá do údolia a za ním znova stúpa, takže trať ide po úbočí;
  - pri trati platia pravidlá z úsekov každej trate v scéne: rovné lôžko pod oboma koľajami, vľavo priekopa a
    zárez, ktorého stena je skala tam, kde reže hlboko (sklon sa pozdĺž trate mení od trávnatého svahu po
    skalnú stenu), vpravo násyp; nad tunelom hora (čím ďalej od portálu, tým vyššia) a pri portáli zvislá skala;
    pod viaduktom roklina, ktorá pokračuje na obe strany; pri stanici široká rovina; cesta k priecestiu rovná až
    za obzor; kaňon a štít veľkých momentov;
  - za poslednou naplánovanou traťou krajina „hádže“, kade trať asi pôjde (ako ju plánuje `trackPlan`), aby sa
    hory pred vlakom nepretvarovali, keď sa trať naplánuje;
  - v púšti sú svahy v stupňoch (rímsy a útesy vrstiev pieskovca), pri trati rovné;
  - krajina ustúpi každej trati, aj trati iného sveta za výhybkou, a na hranici sveta klesne na rovinu, kde ju
    vystrieda pôvodná zem.
- **Na obrazovke** je krajina šesť vnorených mriežok okolo kamery (najbližšia s bodom každý meter, ďalšie stále
  dvakrát hrubšie, spolu asi do 1,5 km). Výšky sa kreslia do malých textúr len vtedy, keď sa mriežka posunie
  alebo sa zmení trať. Povrch je z fotografických textúr podľa toho, čo tam je: tráva (vo flakoch zlatistá), ihličie
  pod lesom, sivá skala so súvrstviami na strmých a zarezaných miestach, sutina pod nimi, sneh na vrcholoch, štrk
  pri trati; v púšti piesok, červená pôda a pásikavý pieskovec s tmavými šmuhami. Skaly sa mapujú z troch strán,
  aby sa na útesoch nenaťahovali, a každá textúra sa mieša s väčšou mierkou, aby sa neopakovala.
- **Les** (`forest.ts`): smreky s asi pätinou zlatých smrekovcov na nižších svahoch, v púšti riedke borievky.
  Strom zblízka je kmeň a praslene vetvičiek s textúrou ihličia (nakreslenou kódom), zďaleka kužeľ; všetky sú v
  dvoch inštancovaných objektoch. Nerastú na trati, ceste, strmine, nad hranicou lesa ani vpravo pri trati, kde
  stojí kamera.
- **Svetlo a vzduch** (`worlds.ts`, `atmosphere.ts`, `sky.ts`): teplé popoludňajšie slnko v horách, jasný deň v
  kaňone, mäkké tiene (väčšia mapa tieňov), svetlo z celej oblohy (environment map z oblohy), opar do diaľky,
  oblaky na oblohe, filmový tone mapping.
- **Trať** (`track.ts`): štrkové lôžko so svahmi, betónové podvaly, koľajnice so skutočným profilom (hlava,
  stojina, päta), vyleštené navrchu, hrdzavé po bokoch.
- **Trolej**: tie isté stožiare a výložníky, ale z pozinkovanej ocele, s keramickými izolátormi (`scenery.ts`
  dáva materiál podľa farby).
- **Vlak** (`trainLook.ts`, `train.ts`): rovnaké rozmery, dvere a zberače, ale zaoblenejšia karoséria v laku, ktorý
  odráža oblohu, tmavé sklo so zaoblenými rohmi, podvozky s pružinami, skrine pod podlahou, klimatizácia na
  streche; zberač z tenkých oceľových rúrok. Iskry ostávajú.
- **Tunel** (`structures.ts`): kamenný portál s oblúkom z klenákov, svorníkom, pilastrami, rímsou a krídlovými
  múrmi, ústie hneď za portálom tmavne, nad ním stúpa hora.
- **Viadukty**: v horách vysoké kamenné piliere s oblúkmi nad roklinou, v púšti oceľová priehradová estakáda na
  betónových pätkách až na dno kaňonu.
- **Dedinka pri stanici** (`village.ts`): v horách chalupy s kamennou podmurovkou, omietnutým prízemím, dreveným
  poschodím s balkónom, okenicami a bridlicovou strechou a kostolík s vežou; v púšti hlinené domy s trámami a
  vodná veža. Stoja na zemi tam, kde sú (svah vyrovná podmurovka).
- **Veľké momenty**: v horách slučka okolo štítu je teraz serpentína vytesaná do úbočia skutočného štítu a film
  ju ukáže zhora celú s vlakom na moste nad vlastnou traťou, potom galériu; v púšti je kaňon vyrezaný do krajiny,
  estakáda siaha na jeho dno a film ukáže vlak zdola z dna kaňonu a potom z jeho okraja s piesočnou búrkou.
- Pôvodné hračkárske stromy, skaly, „hory“, duny a stolové hory sa v týchto svetoch nestavajú; veci na ťukanie
  (chata, srnky, snehuliak, kaktusy, ťavy, pyramída, oáza) ostali a stoja na zemi.

## Zdroje a licencie

Všetky textúry sú fotoskeny z **Poly Haven** s licenciou **CC0** (<https://polyhaven.com/license>): voľné na
akékoľvek použitie vrátane komerčného a predaja v aplikácii, bez povinnosti uvádzať autora (uvádzame ho aj tak).
Stiahne a upraví ich `node scripts/real-assets.mjs` (1K JPG z Poly Havenu, kontrola md5, zmenšenie cez
ImageMagick); zdroj, autor a md5 každého súboru sú v `src/render/real/tex/SOURCES.json`.

| v hre    | textúra                                                                      | autori                                             | licencia | farba / normála (px) |
| -------- | ---------------------------------------------------------------------------- | -------------------------------------------------- | -------- | -------------------- |
| rock     | [Rock Face](https://polyhaven.com/a/rock_face)                               | Greg Zaal, Dario Barresi                           | CC0      | 1024 / 512           |
| canyon   | [Cliff Side](https://polyhaven.com/a/cliff_side)                             | James Ray Cock, Jenelle van Heerden, Dario Barresi | CC0      | 1024 / 512           |
| meadow   | [Aerial Grass Rock](https://polyhaven.com/a/aerial_grass_rock)               | Rob Tuytel                                         | CC0      | 1024 / 512           |
| forest   | [Forest Ground 04](https://polyhaven.com/a/forest_ground_04)                 | Rob Tuytel, Rico Cilliers                          | CC0      | 1024 / 512           |
| snow     | [Snow 02](https://polyhaven.com/a/snow_02)                                   | Rob Tuytel                                         | CC0      | 1024 / 512           |
| sand     | [Sand 01](https://polyhaven.com/a/sand_01)                                   | Rob Tuytel                                         | CC0      | 1024 / 512           |
| redsoil  | [Red Laterite Soil Stones](https://polyhaven.com/a/red_laterite_soil_stones) | Amal Kumar                                         | CC0      | 1024 / 512           |
| ballast  | [Gray Rocks](https://polyhaven.com/a/gray_rocks)                             | Dimitrios Savva                                    | CC0      | 512 / 512            |
| masonry  | [Castle Wall Slates](https://polyhaven.com/a/castle_wall_slates)             | Rob Tuytel                                         | CC0      | 512 / 512            |
| concrete | [Concrete Wall 008](https://polyhaven.com/a/concrete_wall_008)               | Dario Barresi, Charlotte Baglioni                  | CC0      | 512 / 512            |
| planks   | [Weathered Planks](https://polyhaven.com/a/weathered_planks)                 | Dario Barresi, Dimitrios Savva                     | CC0      | 512 / 512            |
| slates   | [Roof Slates 02](https://polyhaven.com/a/roof_slates_02)                     | Rob Tuytel                                         | CC0      | 512 / 512            |
| plaster  | [White Plaster Rough 01](https://polyhaven.com/a/white_plaster_rough_01)     | Rob Tuytel                                         | CC0      | 512 / 512            |
| adobe    | [Clay Plaster](https://polyhaven.com/a/clay_plaster)                         | Amal Kumar                                         | CC0      | 512 / 512            |
| stone    | [Rock Boulder Dry](https://polyhaven.com/a/rock_boulder_dry)                 | Dimitrios Savva, Rico Cilliers                     | CC0      | 512 / 512            |

Ostatné je vlastné, bez cudzích dát:

- **Výšková mapa hôr** `src/render/real/data/relief.r16` (512 × 512 vzoriek po 4 m, 16-bit bez znamienka, little
  endian): vyrobí ju `node scripts/real-heightmap.mjs` z periodického šumu (hrebene) a simulácie dažďovej erózie
  (700 000 kvapiek vyhlbuje žľaby a ukladá sutinu); dlaždica sa opakuje bez švu.
- **Textúra ihličia** stromov je nakreslená kódom (`branchTexture` vo `forest.ts`).
- **3D modely** (smrek, vagón metra, chalupa, kostolík, hlinený dom, vodná veža) stavia hra kódom; ich kópie v
  **glTF binárnom formáte** sú v `docs/ukazka-krajina/modely/*.glb` (`node scripts/real-export.mjs` pri bežiacom
  `REAL=1` dev serveri). Farby sú vo vrcholoch, materiál (kameň, drevo, bridlica...) vo vrcholovom atribúte `_MAT`
  (čísla v `scenery.ts`). Stavby, ktoré sa ohýbajú s traťou (lôžko, koľajnice, trolej, viadukty, portály tunelov),
  vznikajú z pravidiel pozdĺž trate; pravidlá sú opísané tu a v kóde.
- Nič sa nekupovalo ani neplatilo.

### Pre Unity

Priamo sa dajú použiť: textúry (JPG, normály v konvencii OpenGL ako v Unity), výšková mapa (`.r16` je formát
„Import Raw“ terénu Unity, 16-bit, little endian, 512 × 512) a modely GLB (napr. cez glTFast). Prerobiť treba:
funkciu výšky pri trati (`field.ts` je jej presný popis, dá sa prepísať do C# alebo compute shadera), shader
povrchu terénu (miešanie vrstiev podľa sklonu, výšky a masky lesa, `terrain.ts`), les (Unity Terrain Trees alebo
GPU instancing) a stavby pozdĺž trate (rovnaké profily ako tu, napr. cez Splines). Unity zvládne viac: skutočné
stromy so stovkami listov, viac tieňových kaskád, ambient occlusion, hmlu s objemom, dlhšie výhľady.

## Plynulosť, načítanie a veľkosť

Merané 19. 12. 2026. Skutočný iPad ani iPhone nebol k dispozícii (simulátor iOS by aj tak kreslil grafickou kartou
Macu), preto:

- **Čas grafickej karty na snímku** (WebGL timer query v Chromiu, MacBook Pro M1 Pro, obrazovka veľkosti iPadu
  1366 × 1024 pri 1,5× rozlíšení, rovnaká trať, `?stary` = pôvodný vzhľad v tej istej zostave), medián / 90. percentil:

  | pohľad    | hory pôvodne | hory ukážka   | púšť pôvodne | púšť ukážka   |
  | --------- | ------------ | ------------- | ------------ | ------------- |
  | za vlakom | 2,5 / 2,9 ms | 8,1 / 11,2 ms | 2,5 / 2,8 ms | 7,7 / 11,1 ms |
  | zboku     | 2,4 / 3,0 ms | 8,1 / 11,4 ms | 2,4 / 2,7 ms | 9,8 / 11,5 ms |
  | zhora     | 3,2 / 3,7 ms | 8,5 / 11,5 ms | 3,0 / 3,3 ms | 9,3 / 12,1 ms |
  | z kabíny  | 2,9 / 3,3 ms | 7,0 / 10,8 ms | 2,6 / 3,2 ms | 7,5 / 11,5 ms |

  Ukážka stojí grafickú kartu asi 3× viac; najviac terén (asi polovica: textúry povrchu), les a tiene menej.
  Trojuholníkov je 360 až 600 tisíc namiesto 100 až 250 tisíc, volaní kreslenia o 15 viac.

- **Odhad pre zariadenia:** iPad s čipom M1/M2 má asi polovicu grafického výkonu M1 Pro, teda okolo 16 až 18 ms na
  snímku, na hranici 60 fps; hra pod 50 fps sama zníži rozlíšenie z 1,5× na 1× (2,25× menej pixelov) a mala by
  ostať na 60 fps. Staršie iPady (A12 až A14) asi 30 až 45 fps pri 1×. iPhone kreslí asi 4× menej pixelov ako iPad,
  odhad 50 až 60 fps. Treba overiť na Romanovom iPade a iPhone: `?fps`.
- **WebKit (Playwright) s rozlíšením a dotykom iPadu a iPhonu** na nasadenej adrese: výber sveta ťuknutím, jazda v
  horách aj v púšti bez chýb, 60 fps (kreslí grafická karta Macu, teda overenie funkčnosti, nie výkonu).
- **Načítanie** (prvá návšteva, prázdna cache, nasadená stránka): na rýchlom pripojení hra 0,4 až 0,9 s do prvej
  jazdy, ukážka 0,85 až 1,5 s, kým je realistická krajina na obrazovke; na pomalom 4G (9 Mbit/s, 170 ms) hra 1,1 až
  1,4 s, ukážka asi 5 s (pri spustení s výberom sveta sa textúry načítavajú už počas výberu). Ďalšie spustenia idú z
  offline cache.
- **Veľkosť na stiahnutie:** pri prvom spustení hra prenesie 0,33 MB (bez hlasových klipov, tie idú postupne),
  ukážka 4,67 MB, teda **o 4,3 MB viac** (textúry 3,7 MB, výšková mapa 0,5 MB, kód o 30 kB). Celá offline kópia:
  hra 2,4 MB (171 súborov), ukážka 6,6 MB (202 súborov), **+4,2 MB**. V pamäti grafickej karty pribudne asi 75 MB
  textúr (polia textúr s mipmapami).

Zábery pred a po z rovnakého miesta a z veľkých momentov sú v `docs/ukazka-krajina/*.jpg`.

## Známe nedostatky ukážky

- Vagóny metra majú stále herné rozmery (6,2 m, krátke a vysoké), lebo od nich závisia stanice, dvere a kamera;
  pri realistickej krajine preto pôsobia trochu hračkársky. Parné vlaky a vlaky iných súprav majú pôvodný model,
  len lepšie svetlo.
- Veci na ťukanie (chata, srnky, snehuliak, kaktusy, ťavy, pyramída), cestujúci a autá majú pôvodný hračkársky
  tvar; stoja na novej zemi.
- Stromy sú z plôch s ihličím: zďaleka a z výšky vyzerajú dobre, zblízka sú vidieť ploché vetvy.
- Prechod z realistickej krajiny do iného sveta je pás asi 90 m, v ktorom realistická zem klesá na pôvodnú
  rovinu; na hranici je vidieť šev.
- Hory sú vždy vľavo od trate a údolie vpravo (aby bočná kamera nebola v kopci); trať sa nikdy nevinie po
  opačnom svahu.
- Tiene padajú len do asi 70 m od vlaku.

## Čo ďalej (ak Roman schváli)

Pozri odhad pre všetkých osem svetov v správe pre Romana; technicky: zlúčiť vetvu do `main` ako novú verziu, v
`flags.ts` zapnúť realistický vzhľad pre ďalšie svety a každému dať vlastnú „krajinu“ (`LAND` v `field.ts`),
povrch v `terrain.ts`, les a stavby.
