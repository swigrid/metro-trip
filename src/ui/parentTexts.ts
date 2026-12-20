/*
 * The parent menu's texts in Slovak, Czech and English (see i18n.ts). Only
 * the grown-up reads these; the game itself stays without words to read.
 */
import type { Features, Quality } from '../core/save';
import type { Lang } from './i18n';

export interface ParentTexts {
  dialog: string;
  title: string;
  close: string;
  off: string;
  asleep: string;
  left: (min: number) => string;
  minutes: (m: number) => string;
  dayTitle: string;
  dayHint: string;
  newDayAsleep: string;
  newDay: string;
  modeTitle: string;
  trip: string;
  driver: string;
  modeHint: string;
  featuresTitle: string;
  lureTitle: string;
  lureHint: string;
  feature: Record<keyof Features, [string, string]>;
  on: string;
  offSwitch: string;
  volume: string;
  voiceTitle: string;
  voiceHint: string;
  voiceTest: string;
  recTitle: string;
  recHint: string;
  recNone: string;
  recGate: string;
  recStop: string;
  recAgain: string;
  rec: string;
  play: string;
  del: string;
  qualityTitle: string;
  quality: Record<Quality, string>;
  qualityHint: (fps: number, ratio: string) => string;
  progressTitle: string;
  progressSmall: (stickers: number, all: number, trains: number) => string;
  progressHint: string;
  clear: string;
  clearSure: string;
  toApp: string;
  toAppHint: string;
  footer: (version: string) => string;
  privacyTitle: string;
  privacy: string;
  privacyMore: string;
  licenses: string;
  licensesIntro: string;
  gateTitle: string;
  gateAsk: (words: string) => string;
  gateWrong: string;
  gateCancel: string;
  gateErase: string;
  noWebGL: string;
}

const SK: ParentTexts = {
  dialog: 'Rodičovské nastavenia',
  title: 'Pre rodiča',
  close: 'Zavrieť',
  off: 'vypnuté',
  asleep: 'metro spí',
  left: (min) => `zostáva ${min} min`,
  minutes: (m) => (m ? `${m} min` : 'vypnuté'),
  dayTitle: 'Koniec dňa: čas hrania',
  dayHint:
    'Keď čas uplynie, na trati sa pomaly zotmie, vlak odíde do depa, zhasnú mu svetlá, potom svetlá v hale, povie „Good night!“ a ide spať (bez textu, s uspávankou). Vypnuté: hra nekončí.',
  newDayAsleep: 'Nový deň: pustiť metro znova',
  newDay: 'Začať odznova (nový deň)',
  modeTitle: 'Režim hry',
  trip: 'Výlet',
  driver: 'Strojvodca',
  modeHint:
    'Výlet: všetko ide samo. Strojvodca: vlak ide medzi udalosťami sám, ale na štarte, pred červeným návestidlom a pred výhybkou zastaví a trpezlivo čaká, kým dieťa ťukne (zelené tlačidlo, návestidlo, smer výhybky). Po chvíli jemne napovie. Na začiatku hry si režim vyberá dieťa dvoma obrázkami.',
  featuresTitle: 'Novinky v hre',
  lureTitle: 'Lákanie do svetov',
  lureHint:
    'Jemné pozvánky do svetov, kam dieťa chodí menej. Nič nenúti: na každej výhybke stále vyberá dieťa a v obľúbenom svete nič nestratí.',
  feature: {
    passengers: [
      'Cestujúci a nálepky',
      'Na stanici nastúpi cestujúci s bublinou sveta, kam chce ísť. Keď dieťa na výhybke vyberie jeho svet, na najbližšej stanici tam vystúpi, zamáva a dá nálepku do albumu. Nálepky odomykajú v depe nové súpravy: prvú už po 2 nálepkách (pár minút hrania), druhú po 4, potom vždy po 3; plná strana odomkne svoju súpravu.',
    ],
    seek: [
      'Hľadačka',
      'Občas sa hore ukáže bublina s obrázkom niečoho, čo príde popri trati (traktor, orol, delfín, vrtuľník…). Keď to dieťa uvidí a ťukne naň, dostane nálepku a hlas povie slovo. Keď to prejde bez ťuknutia, nič sa nestane. Vypnuté: túto nálepku dajú aj cestujúci.',
    ],
    workshop: [
      'Dielňa',
      'V depe (štetec) si dieťa vyfarbí vybraný vlak, nalepí naň nálepky z albumu a postaví si vlastnú stanicu zo striech, lavičiek, kvetov, lámp, stromov a zvierat. Vlak potom jazdí v jeho farbách a jeho stanica sa objaví asi na každej tretej stanici. Vypnuté: vlaky aj stanice ako pôvodne.',
    ],
    christmas: [
      'Vianočná krajina',
      'Zo zasnežených hôr vedie výhybka na Severný pól (malá ikona pri horách): večer, sneženie a polárna žiara. Vlak sa pri vjazde kúzlom premení na sviatočný parný expres a pri odchode späť. Santove sane so sobmi lietajú nad vlakom a zhadzujú darčeky; po ťuknutí sa darček rozbalí a hračka ide do albumu. Snehuliaci tancujú a kýchajú, elfovia sa sánkujú o preteky s vlakom. Je v hre celý rok. Vypnuté: svet zmizne z výhybiek, radu svetov aj albumu.',
    ],
    scenic: [
      'Veľkolepé zábery',
      'V každom svete raz za prejazd príde veľké miesto: na lúkach vysoký viadukt nad údolím s vodopádom, v horách slučka okolo štítu nad vlastnou traťou a lavínová galéria, pri mori útes s majákom, v meste visutý most nad riekou, v púšti viadukt nad kaňonom s piesočnou búrkou, v džungli most pred vodopádom a vodná clona, v prístave zdvíhací most s loďou a v daždi dúha nad traťou. Kamera na pár sekúnd prestrihne na filmový záber s čiernymi pásmi a potom sa plynulo vráti. Vlak ide ďalej, ťukanie, trúbenie aj výhybky fungujú. Vypnuté: trať bez veľkých miest a bez filmových záberov.',
    ],
    unlockWorlds: [
      'Odomykanie svetov',
      'Nová hra začína s tromi svetmi (lúka, hory, more) a každé štyri stanice sa rozsvieti ďalší. Je to odmena za jazdenie, odomknuté svety ostanú. Vypnuté: všetky svety hneď.',
    ],
    peek: [
      'Záblesk sveta',
      'Keď výhybka vedie do iného sveta, spoza jej tlačidla vykukne okienko v tvare tunela s kúskom toho sveta (vyskakujúci delfín, kývajúca sa palma, opica na liane…). Ťuknutie naň vyberie tú cestu.',
    ],
    friend: [
      'Kamarát z obľúbeného sveta',
      'Občas na nástupišti namiesto cestujúceho čaká kamarát zo sveta, kde dieťa jazdí najviac (snehuliak z hôr, ovečka z lúky, krab z mora…). Chce sa pozrieť do sveta, kam dieťa chodí málo; keď ho tam dieťa dovezie, poskakuje od radosti a dá nálepku.',
    ],
    pull: [
      'Plný album ťahá inam',
      'Keď je strana albumu niektorého sveta plná, cestujúci tam chcú ísť už len zriedka a radšej volia svety, kde v albume ešte chýbajú nálepky. V ich bubline je silueta nálepky, ktorú prinesú.',
    ],
    grow: [
      'Obľúbený svet rastie',
      'Vo svete, kde dieťa jazdí najviac, pribúdajú nové veci: v horách sánkujúce deti, snežná fréza a polárna žiara, na lúke šarkany, balóny a zajace, pri mori surferi, regata a veľryba, a tak ďalej v každom svete.',
    ],
  },
  on: 'Zapnuté',
  offSwitch: 'Vypnuté',
  volume: 'Hlasitosť',
  voiceTitle: 'Anglické slová',
  voiceHint:
    'Po ťuknutí hra po anglicky povie, čo dieťa vybralo: vlak, svet, zvieratko, výhybku, kameru či stanicu. Hovorí nahratý ženský hlas s britskou angličtinou, funguje aj bez internetu.',
  voiceTest: '▶ Vypočuť ukážku',
  recTitle: 'Hlásenia staníc',
  recHint:
    'Nahraj krátke hlásenie (do 8 s) pre stanicu v každom svete. Nahrávky ostávajú len v tomto zariadení. Bez nahrávky zaznie gong.',
  recNone: 'Tento prehliadač nevie nahrávať zvuk. Na staniciach zaznie gong.',
  recGate: 'Pred prvým nahrávaním treba vyriešiť úlohu pre dospelého (mikrofón).',
  recStop: '■ Stop',
  recAgain: '● Znova',
  rec: '● Nahrať',
  play: 'Prehrať',
  del: 'Vymazať',
  qualityTitle: 'Grafika',
  quality: { auto: 'Automaticky', high: 'Vysoká', low: 'Úsporná' },
  qualityHint: (fps, ratio) =>
    `Teraz ${fps} snímok za sekundu, rozlíšenie ${ratio}×. Automaticky sa kvalita zníži, keď je zariadenie pomalé.`,
  progressTitle: 'Postup v hre',
  progressSmall: (st, all, tr) => `${st} z ${all} nálepiek, ${tr} nových súprav`,
  progressHint:
    'Album, odomknuté súpravy a objavené svety sa ukladajú v tomto zariadení a prežijú aj aktualizáciu hry.',
  clear: 'Vymazať postup (album, súpravy, svety)',
  clearSure: 'Naozaj vymazať celý postup?',
  toApp: 'Preniesť postup do aplikácie',
  toAppHint:
    'Ak je v zariadení aplikácia Metro na výlete z App Store, tlačidlo ju otvorí a pridá do nej album, súpravy a svety z tejto hry. Tu postup ostane, nič sa nestratí.',
  footer: (v) => `Ťuknutím na ✕ sa hra vráti dieťaťu. Verzia ${v}.`,
  privacyTitle: 'Súkromie a licencie',
  privacy:
    'Hra nezbiera žiadne osobné údaje a nič neposiela na internet: nemá reklamy, analytiku, účty ani nákupy. Postup a nastavenia sa ukladajú v tomto zariadení. Nahrávky hlásení ostávajú v zariadení a nikam sa neposielajú.',
  privacyMore: 'Celé zásady ochrany súkromia: swigrid.github.io/metro/privacy',
  licenses: 'Licencie',
  licensesIntro: 'Modely, piktogramy a zvuky sú vlastné. Hra používa tieto diela:',
  gateTitle: 'Len pre dospelého',
  gateAsk: (w) => `Ťukni na číslo ${w}.`,
  gateWrong: 'To nie je ono, skús to znova.',
  gateCancel: 'Zrušiť',
  gateErase: 'Zmazať',
  noWebGL: 'Toto zariadenie nevie zobraziť 3D grafiku (WebGL).',
};

const CS: ParentTexts = {
  dialog: 'Rodičovské nastavení',
  title: 'Pro rodiče',
  close: 'Zavřít',
  off: 'vypnuto',
  asleep: 'metro spí',
  left: (min) => `zbývá ${min} min`,
  minutes: (m) => (m ? `${m} min` : 'vypnuto'),
  dayTitle: 'Konec dne: čas hraní',
  dayHint:
    'Když čas vyprší, na trati se pomalu setmí, vlak odjede do depa, zhasnou mu světla, potom světla v hale, řekne „Good night!“ a jde spát (bez textu, s ukolébavkou). Vypnuto: hra nekončí.',
  newDayAsleep: 'Nový den: pustit metro znovu',
  newDay: 'Začít znovu (nový den)',
  modeTitle: 'Režim hry',
  trip: 'Výlet',
  driver: 'Strojvedoucí',
  modeHint:
    'Výlet: všechno jede samo. Strojvedoucí: vlak jede mezi událostmi sám, ale na startu, před červeným návěstidlem a před výhybkou zastaví a trpělivě čeká, až dítě ťukne (zelené tlačítko, návěstidlo, směr výhybky). Po chvíli jemně napoví. Na začátku hry si režim vybírá dítě dvěma obrázky.',
  featuresTitle: 'Novinky ve hře',
  lureTitle: 'Lákání do světů',
  lureHint:
    'Jemné pozvánky do světů, kam dítě jezdí méně. Nic nenutí: na každé výhybce stále vybírá dítě a v oblíbeném světě nic neztratí.',
  feature: {
    passengers: [
      'Cestující a samolepky',
      'Na stanici nastoupí cestující s bublinou světa, kam chce jet. Když dítě na výhybce vybere jeho svět, na nejbližší stanici tam vystoupí, zamává a dá samolepku do alba. Samolepky odemykají v depu nové soupravy: první už po 2 samolepkách (pár minut hraní), druhou po 4, potom vždy po 3; plná strana odemkne svou soupravu.',
    ],
    seek: [
      'Hledačka',
      'Občas se nahoře ukáže bublina s obrázkem něčeho, co pojede kolem trati (traktor, orel, delfín, vrtulník…). Když to dítě uvidí a ťukne na to, dostane samolepku a hlas řekne slovo. Když to projede bez ťuknutí, nic se nestane. Vypnuto: tuto samolepku dají i cestující.',
    ],
    workshop: [
      'Dílna',
      'V depu (štětec) si dítě vybarví vybraný vlak, nalepí na něj samolepky z alba a postaví si vlastní stanici ze střech, laviček, květin, lamp, stromů a zvířat. Vlak pak jezdí v jeho barvách a jeho stanice se objeví asi na každé třetí stanici. Vypnuto: vlaky i stanice jako původně.',
    ],
    christmas: [
      'Vánoční krajina',
      'Ze zasněžených hor vede výhybka na severní pól (malá ikona u hor): večer, sněžení a polární záře. Vlak se při vjezdu kouzlem promění ve sváteční parní expres a při odjezdu zpět. Santovy saně se soby létají nad vlakem a shazují dárky; po ťuknutí se dárek rozbalí a hračka jde do alba. Sněhuláci tančí a kýchají, elfové se sáňkují o závod s vlakem. Je ve hře celý rok. Vypnuto: svět zmizí z výhybek, řady světů i alba.',
    ],
    scenic: [
      'Velkolepé záběry',
      'V každém světě jednou za průjezd přijde velké místo: na loukách vysoký viadukt nad údolím s vodopádem, v horách smyčka kolem štítu nad vlastní tratí a lavinová galerie, u moře útes s majákem, ve městě visutý most nad řekou, v poušti viadukt nad kaňonem s písečnou bouří, v džungli most před vodopádem a vodní clona, v přístavu zvedací most s lodí a v dešti duha nad tratí. Kamera na pár sekund přestřihne na filmový záběr s černými pruhy a potom se plynule vrátí. Vlak jede dál, ťukání, troubení i výhybky fungují. Vypnuto: trať bez velkých míst a bez filmových záběrů.',
    ],
    unlockWorlds: [
      'Odemykání světů',
      'Nová hra začíná se třemi světy (louka, hory, moře) a každé čtyři stanice se rozsvítí další. Je to odměna za ježdění, odemčené světy zůstanou. Vypnuto: všechny světy hned.',
    ],
    peek: [
      'Záblesk světa',
      'Když výhybka vede do jiného světa, zpoza jejího tlačítka vykoukne okénko ve tvaru tunelu s kouskem toho světa (vyskakující delfín, kývající se palma, opice na liáně…). Ťuknutí na něj vybere tu cestu.',
    ],
    friend: [
      'Kamarád z oblíbeného světa',
      'Občas na nástupišti místo cestujícího čeká kamarád ze světa, kde dítě jezdí nejvíc (sněhulák z hor, ovečka z louky, krab z moře…). Chce se podívat do světa, kam dítě jezdí málo; když ho tam dítě doveze, poskakuje radostí a dá samolepku.',
    ],
    pull: [
      'Plné album táhne jinam',
      'Když je strana alba některého světa plná, cestující tam chtějí jet už jen zřídka a raději volí světy, kde v albu ještě chybějí samolepky. V jejich bublině je silueta samolepky, kterou přinesou.',
    ],
    grow: [
      'Oblíbený svět roste',
      'Ve světě, kde dítě jezdí nejvíc, přibývají nové věci: v horách sáňkující děti, sněžná fréza a polární záře, na louce draci, balóny a zajíci, u moře surfaři, regata a velryba, a tak dál v každém světě.',
    ],
  },
  on: 'Zapnuto',
  offSwitch: 'Vypnuto',
  volume: 'Hlasitost',
  voiceTitle: 'Anglická slova',
  voiceHint:
    'Po ťuknutí hra anglicky řekne, co dítě vybralo: vlak, svět, zvířátko, výhybku, kameru či stanici. Mluví nahraný ženský hlas s britskou angličtinou, funguje i bez internetu.',
  voiceTest: '▶ Poslechnout ukázku',
  recTitle: 'Hlášení stanic',
  recHint:
    'Nahrajte krátké hlášení (do 8 s) pro stanici v každém světě. Nahrávky zůstávají jen v tomto zařízení. Bez nahrávky zazní gong.',
  recNone: 'Tento prohlížeč neumí nahrávat zvuk. Na stanicích zazní gong.',
  recGate: 'Před prvním nahráváním je třeba vyřešit úkol pro dospělého (mikrofon).',
  recStop: '■ Stop',
  recAgain: '● Znovu',
  rec: '● Nahrát',
  play: 'Přehrát',
  del: 'Smazat',
  qualityTitle: 'Grafika',
  quality: { auto: 'Automaticky', high: 'Vysoká', low: 'Úsporná' },
  qualityHint: (fps, ratio) =>
    `Teď ${fps} snímků za sekundu, rozlišení ${ratio}×. Když je zařízení pomalé, kvalita se automaticky sníží.`,
  progressTitle: 'Postup ve hře',
  progressSmall: (st, all, tr) => `${st} z ${all} samolepek, ${tr} nových souprav`,
  progressHint:
    'Album, odemčené soupravy a objevené světy se ukládají v tomto zařízení a přežijí i aktualizaci hry.',
  clear: 'Smazat postup (album, soupravy, světy)',
  clearSure: 'Opravdu smazat celý postup?',
  toApp: 'Přenést postup do aplikace',
  toAppHint:
    'Pokud je v zařízení aplikace Metro na výletě z App Store, tlačítko ji otevře a přidá do ní album, soupravy a světy z této hry. Tady postup zůstane, nic se neztratí.',
  footer: (v) => `Ťuknutím na ✕ se hra vrátí dítěti. Verze ${v}.`,
  privacyTitle: 'Soukromí a licence',
  privacy:
    'Hra nesbírá žádné osobní údaje a nic neposílá na internet: nemá reklamy, analytiku, účty ani nákupy. Postup a nastavení se ukládají v tomto zařízení. Nahrávky hlášení zůstávají v zařízení a nikam se neposílají.',
  privacyMore: 'Celé zásady ochrany soukromí: swigrid.github.io/metro/privacy',
  licenses: 'Licence',
  licensesIntro: 'Modely, piktogramy a zvuky jsou vlastní. Hra používá tato díla:',
  gateTitle: 'Jen pro dospělé',
  gateAsk: (w) => `Ťukněte na číslo ${w}.`,
  gateWrong: 'To není ono, zkuste to znovu.',
  gateCancel: 'Zrušit',
  gateErase: 'Smazat',
  noWebGL: 'Toto zařízení neumí zobrazit 3D grafiku (WebGL).',
};

const EN: ParentTexts = {
  dialog: 'Parent settings',
  title: 'For parents',
  close: 'Close',
  off: 'off',
  asleep: 'the metro is asleep',
  left: (min) => `${min} min left`,
  minutes: (m) => (m ? `${m} min` : 'off'),
  dayTitle: 'End of the day: play time',
  dayHint:
    'When the time is up, it slowly gets dark along the line, the train goes to the depot, its lights go out, then the lights in the hall, it says “Good night!” and goes to sleep (no text, with a lullaby). Off: the game does not end.',
  newDayAsleep: 'New day: wake the metro up',
  newDay: 'Start over (new day)',
  modeTitle: 'Game mode',
  trip: 'Trip',
  driver: 'Driver',
  modeHint:
    'Trip: everything goes by itself. Driver: the train runs by itself between events, but at the start, before a red signal and before a junction it stops and waits patiently for the child to tap (the green button, the signal, a direction). After a while it gives a gentle hint. At the start of the game the child picks the mode from two pictures.',
  featuresTitle: 'New in the game',
  lureTitle: 'Invitations to other worlds',
  lureHint:
    'Gentle invitations to worlds the child visits less. Nothing is forced: the child still chooses at every junction and loses nothing in the favourite world.',
  feature: {
    passengers: [
      'Travellers and stickers',
      'A traveller boards at a station with a bubble showing the world they want to go to. When the child picks that world at a junction, the traveller gets off at the next station there, waves and gives a sticker for the album. Stickers unlock new trains in the depot: the first after just 2 stickers (a few minutes of play), the second after 4, then every 3; a full page unlocks its own train.',
    ],
    seek: [
      'Spot it',
      'Now and then a bubble at the top shows something that will come along the line (a tractor, an eagle, a dolphin, a helicopter…). When the child spots it and taps it, they get a sticker and the voice says the word. If it passes without a tap, nothing happens. Off: the travellers give this sticker too.',
    ],
    workshop: [
      'Workshop',
      'In the depot (the brush) the child paints the chosen train, puts album stickers on it and builds their own station from roofs, benches, flowers, lamps, trees and animals. The train then runs in their colours and their station appears at about every third station. Off: trains and stations as before.',
    ],
    christmas: [
      'Christmas land',
      'From the snowy mountains a junction leads to the North Pole (a small icon by the mountains): evening, snowfall and the northern lights. On the way in the train magically turns into a festive steam express, and back on the way out. Santa’s sleigh with reindeer flies over the train and drops presents; a tap unwraps a present and the toy goes into the album. Snowmen dance and sneeze, elves race the train on sledges. It is in the game all year round. Off: the world disappears from junctions, the row of worlds and the album.',
    ],
    scenic: [
      'Grand moments',
      'Once on every ride through a world comes a grand place: a tall viaduct over a valley with a waterfall on the meadows, a loop round a peak above its own line and an avalanche gallery in the mountains, a cliff with a lighthouse by the sea, a suspension bridge over a river in the city, a viaduct over a canyon with a sandstorm in the desert, a bridge in front of a waterfall and a curtain of water in the jungle, a lifting bridge with a ship in the harbour and a rainbow over the line in the rain. For a few seconds the camera cuts to a film shot with black bars and then glides back. The train keeps going, and tapping, the horn and the junctions all still work. Off: a line without grand places or film shots.',
    ],
    unlockWorlds: [
      'Unlocking worlds',
      'A new game starts with three worlds (meadow, mountains, sea) and every four stations another one lights up. It is a reward for riding, and unlocked worlds stay. Off: all worlds at once.',
    ],
    peek: [
      'A peek into a world',
      'When a junction leads to another world, a tunnel-shaped window with a piece of that world peeks out from behind its button (a leaping dolphin, a swaying palm, a monkey on a vine…). Tapping it picks that way.',
    ],
    friend: [
      'A friend from the favourite world',
      'Now and then a friend from the world the child rides in most waits on the platform instead of a traveller (a snowman from the mountains, a lamb from the meadow, a crab from the sea…). It wants to see a world the child seldom visits; when the child takes it there, it jumps for joy and gives a sticker.',
    ],
    pull: [
      'A full album pulls elsewhere',
      'When a world’s album page is full, travellers rarely want to go there and prefer worlds whose stickers are still missing. Their bubble shows the outline of the sticker they will bring.',
    ],
    grow: [
      'The favourite world grows',
      'In the world where the child rides most, new things appear: children sledging, a snow blower and the northern lights in the mountains, kites, balloons and rabbits on the meadow, surfers, a regatta and a whale by the sea, and so on in every world.',
    ],
  },
  on: 'On',
  offSwitch: 'Off',
  volume: 'Volume',
  voiceTitle: 'English words',
  voiceHint:
    'After a tap the game says in English what the child picked: a train, a world, an animal, a junction, a camera or a station. A recorded female voice with British English speaks, and it works offline too.',
  voiceTest: '▶ Play a sample',
  recTitle: 'Station announcements',
  recHint:
    'Record a short announcement (up to 8 s) for the station in each world. Recordings stay on this device only. Without a recording a chime plays.',
  recNone: 'This browser cannot record sound. A chime plays at stations.',
  recGate: 'Before the first recording there is a task for a grown-up (microphone).',
  recStop: '■ Stop',
  recAgain: '● Again',
  rec: '● Record',
  play: 'Play',
  del: 'Delete',
  qualityTitle: 'Graphics',
  quality: { auto: 'Automatic', high: 'High', low: 'Battery saver' },
  qualityHint: (fps, ratio) =>
    `Now ${fps} frames per second, resolution ${ratio}×. The quality goes down automatically when the device is slow.`,
  progressTitle: 'Progress',
  progressSmall: (st, all, tr) => `${st} of ${all} stickers, ${tr} new trains`,
  progressHint:
    'The album, unlocked trains and discovered worlds are saved on this device and survive game updates.',
  clear: 'Erase progress (album, trains, worlds)',
  clearSure: 'Really erase all progress?',
  toApp: 'Move progress to the app',
  toAppHint:
    'If the Metro Trip app from the App Store is on this device, this button opens it and adds the album, trains and worlds from this game. The progress stays here too, nothing is lost.',
  footer: (v) => `Tap ✕ to give the game back to the child. Version ${v}.`,
  privacyTitle: 'Privacy and licences',
  privacy:
    'The game collects no personal data and sends nothing over the internet: no ads, no analytics, no accounts and no purchases. Progress and settings are saved on this device. Recorded announcements stay on the device and are never sent anywhere.',
  privacyMore: 'Full privacy policy: swigrid.github.io/metro/privacy',
  licenses: 'Licences',
  licensesIntro: 'The models, pictures and sounds are our own. The game uses these works:',
  gateTitle: 'For grown-ups only',
  gateAsk: (w) => `Tap the number ${w}.`,
  gateWrong: 'Not quite, please try again.',
  gateCancel: 'Cancel',
  gateErase: 'Erase',
  noWebGL: 'This device cannot show 3D graphics (WebGL).',
};

export const PARENT_TEXTS: Record<Lang, ParentTexts> = { sk: SK, cs: CS, en: EN };

/**
 * In the App Store edition progress is also kept in the parent's iCloud
 * (Key-Value Store), so it is the same on all their devices.
 */
export const APP_PRIVACY: Record<Lang, string> = {
  sk: 'Hra nezbiera žiadne osobné údaje a nič neposiela nám ani nikomu inému: nemá reklamy, analytiku, účty ani nákupy. Postup a nastavenia sa ukladajú v tomto zariadení a postup aj vo vašom iCloude, aby bol rovnaký na všetkých vašich zariadeniach (k iCloudu nemáme prístup). Nahrávky hlásení ostávajú v zariadení. Aplikáciu vydáva DBest, s. r. o., Úžiny 7468/3, 831 06 Bratislava, IČO 47 665 327, kontakt dbest@autolog.pro.',
  cs: 'Hra nesbírá žádné osobní údaje a nic neposílá nám ani nikomu jinému: nemá reklamy, analytiku, účty ani nákupy. Postup a nastavení se ukládají v tomto zařízení a postup i ve vašem iCloudu, aby byl stejný na všech vašich zařízeních (k iCloudu nemáme přístup). Nahrávky hlášení zůstávají v zařízení. Aplikaci vydává DBest, s. r. o., Úžiny 7468/3, 831 06 Bratislava, IČO 47 665 327, kontakt dbest@autolog.pro.',
  en: 'The game collects no personal data and sends nothing to us or anyone else: no ads, no analytics, no accounts and no purchases. Progress and settings are saved on this device, and progress also in your iCloud so it is the same on all your devices (we have no access to your iCloud). Recorded announcements stay on the device. The app is published by DBest, s. r. o., Úžiny 7468/3, 831 06 Bratislava, Slovakia, company ID 47 665 327, contact dbest@autolog.pro.',
};

/** The works the game is built with (their licences ask for the notice to come along). */
export const LICENSES: { name: string; notice: string; store?: boolean; web?: boolean }[] = [
  { name: 'three.js', notice: 'MIT License. Copyright © 2010-2026 three.js authors.' },
  { name: 'Vite', notice: 'MIT License. Copyright (c) 2019-present, VoidZero Inc. and Vite contributors.' },
  { name: 'Capacitor', notice: 'MIT License. Copyright (c) 2017-present Drifty Co.', store: true },
  {
    name: 'Workbox, vite-plugin-pwa',
    notice: 'MIT License. Copyright 2018 Google LLC; Copyright (c) 2020-PRESENT Anthony Fu.',
    web: true,
  },
  {
    name: 'Kokoro-82M (hexgrad)',
    notice: 'The English words were recorded with this voice model. Apache License 2.0.',
  },
  {
    name: 'Jingle Bells, We Wish You a Merry Christmas, Deck the Halls, O Christmas Tree',
    notice: 'Public domain melodies, played by the game’s own music box.',
  },
];

export const MIT_TEXT =
  'Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.';
