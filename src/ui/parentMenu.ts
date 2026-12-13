/*
 * Parent menu. Hidden behind holding the top-right corner for 3 seconds.
 * Short Slovak labels are fine here: it is for the parent, not the child.
 */
import { recordClip, VoiceRecorder } from '../audio/recordings';
import { PLAY_MINUTE_OPTIONS, type Features, type Quality, type RideMode } from '../core/save';
import type { WorldId } from '../core/types';
import { WORLD_ICON } from './icons';

export const HOLD_MS = 3000;

declare const __APP_VERSION__: string;

export interface ParentState {
  playMinutes: number;
  volume: number;
  quality: Quality;
  /** Say in English what the child picked (recorded clips). */
  voice: boolean;
  /** The parent's switches for new parts of the game. */
  features: Features;
  mode: RideMode;
  /** Stickers in the album and special trains unlocked (for the parent's overview). */
  stickers: number;
  stickersAll: number;
  trains: number;
  /** Seconds of play left (Infinity without a limit). */
  remaining: number;
  asleep: boolean;
  recorded: WorldId[];
  /** Measured frames per second and the current render resolution factor. */
  fps: number;
  pixelRatio: number;
}

export interface ParentHandlers {
  state(): Promise<ParentState>;
  setPlayMinutes(m: number): void;
  setVolume(v: number): void;
  setQuality(q: Quality): void;
  setVoice(on: boolean): void;
  /** Say a sample word so the parent hears the voice. */
  testVoice(): void;
  setFeature(key: keyof Features, on: boolean): void;
  setMode(m: RideMode): void;
  /** Forget the album, the unlocked trains and the discovered worlds. */
  resetProgress(): void;
  newDay(): void;
  saveRecording(w: WorldId, blob: Blob): Promise<void>;
  playRecording(w: WorldId): Promise<void>;
  deleteRecording(w: WorldId): Promise<void>;
  opened(): void;
  closed(): void;
}

/** The parent's switches for new parts of the game: what each is called and what it does. */
const FEATURES: [keyof Features, string, string][] = [
  [
    'passengers',
    'Cestujúci a nálepky',
    'Na stanici nastúpi cestujúci s bublinou sveta, kam chce ísť. Keď dieťa na výhybke vyberie jeho svet, na najbližšej stanici tam vystúpi, zamáva a dá nálepku do albumu. Nálepky odomykajú v depe nové súpravy: prvú už po 2 nálepkách (pár minút hrania), druhú po 4, potom vždy po 3; plná strana odomkne svoju súpravu.',
  ],
  [
    'seek',
    'Hľadačka',
    'Občas sa hore ukáže bublina s obrázkom niečoho, čo príde popri trati (traktor, orol, delfín, vrtuľník…). Keď to dieťa uvidí a ťukne naň, dostane nálepku a hlas povie slovo. Keď to prejde bez ťuknutia, nič sa nestane. Vypnuté: túto nálepku dajú aj cestujúci.',
  ],
  [
    'workshop',
    'Dielňa',
    'V depe (štetec) si dieťa vyfarbí vybraný vlak, nalepí naň nálepky z albumu a postaví si vlastnú stanicu zo striech, lavičiek, kvetov, lámp, stromov a zvierat. Vlak potom jazdí v jeho farbách a jeho stanica sa objaví asi na každej tretej stanici. Vypnuté: vlaky aj stanice ako pôvodne.',
  ],
  [
    'christmas',
    'Vianočná krajina',
    'Zo zasnežených hôr vedie výhybka na Severný pól (malá ikona pri horách): večer, sneženie a polárna žiara. Vlak sa pri vjazde kúzlom premení na sviatočný parný expres a pri odchode späť. Santove sane so sobmi lietajú nad vlakom a zhadzujú darčeky; po ťuknutí sa darček rozbalí a hračka ide do albumu. Snehuliaci tancujú a kýchajú, elfovia sa sánkujú o preteky s vlakom. Je v hre celý rok. Vypnuté: svet zmizne z výhybiek, radu svetov aj albumu.',
  ],
  [
    'scenic',
    'Veľkolepé zábery',
    'V každom svete raz za prejazd príde veľké miesto: na lúkach vysoký viadukt nad údolím s vodopádom, v horách slučka okolo štítu, po ktorej vlak prejde nad vlastnou traťou, a lavínová galéria. Kamera na pár sekúnd prestrihne na filmový záber s čiernymi pásmi a potom sa plynulo vráti. Vlak ide ďalej, ťukanie, trúbenie aj výhybky fungujú. Vypnuté: trať bez veľkých miest a bez filmových záberov.',
  ],
  [
    'unlockWorlds',
    'Odomykanie svetov',
    'Nová hra začína s tromi svetmi (lúka, hory, more) a každé štyri stanice sa rozsvieti ďalší. Je to odmena za jazdenie, odomknuté svety ostanú. Vypnuté: všetky svety hneď.',
  ],
];

/** The switches of the luring into other worlds (see core/lure.ts). */
const LURE: [keyof Features, string, string][] = [
  [
    'peek',
    'Záblesk sveta',
    'Keď výhybka vedie do iného sveta, spoza jej tlačidla vykukne okienko v tvare tunela s kúskom toho sveta (vyskakujúci delfín, kývajúca sa palma, opica na liane…). Ťuknutie naň vyberie tú cestu.',
  ],
  [
    'friend',
    'Kamarát z obľúbeného sveta',
    'Občas na nástupišti namiesto cestujúceho čaká kamarát zo sveta, kde dieťa jazdí najviac (snehuliak z hôr, ovečka z lúky, krab z mora…). Chce sa pozrieť do sveta, kam dieťa chodí málo; keď ho tam dieťa dovezie, poskakuje od radosti a dá nálepku.',
  ],
  [
    'pull',
    'Plný album ťahá inam',
    'Keď je strana albumu niektorého sveta plná, cestujúci tam chcú ísť už len zriedka a radšej volia svety, kde v albume ešte chýbajú nálepky. V ich bubline je silueta nálepky, ktorú prinesú.',
  ],
  [
    'grow',
    'Obľúbený svet rastie',
    'Vo svete, kde dieťa jazdí najviac, pribúdajú nové veci: v horách sánkujúce deti, snežná fréza a polárna žiara, na lúke šarkany, balóny a zajace, pri mori surferi, regata a veľryba, a tak ďalej v každom svete.',
  ],
];

/** One switch: its name, on and off, and what it does. */
const feature =
  (on: Features) =>
  ([key, name, hint]: [keyof Features, string, string]) =>
    `<div class="feature"><div class="seg">
              <span class="fname">${name}</span>
              <button type="button" data-act="feature" data-k="${key}" data-v="on" aria-pressed="${on[key]}">Zapnuté</button>
              <button type="button" data-act="feature" data-k="${key}" data-v="off" aria-pressed="${!on[key]}">Vypnuté</button>
            </div><p class="hint">${hint}</p></div>`;

const QUALITY: [Quality, string][] = [
  ['auto', 'Automaticky'],
  ['high', 'Vysoká'],
  ['low', 'Úsporná'],
];

export class ParentMenu {
  private readonly corner: HTMLDivElement;
  private readonly panel: HTMLDivElement;
  private holdTimer: ReturnType<typeof setTimeout> | null = null;
  private recorder: VoiceRecorder | null = null;
  private recordingWorld: WorldId | null = null;
  private confirmClear = false;

  constructor(
    parent: HTMLElement,
    private readonly worlds: readonly WorldId[],
    private readonly h: ParentHandlers,
  ) {
    this.corner = document.createElement('div');
    this.corner.className = 'parent-corner';
    this.corner.innerHTML =
      '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="18" fill="none" stroke="rgba(255,255,255,.9)" stroke-width="5" stroke-dasharray="113.1" stroke-dashoffset="113.1"/></svg>';
    const start = (e: PointerEvent) => {
      e.stopPropagation();
      this.corner.classList.add('holding');
      this.holdTimer = setTimeout(() => {
        this.corner.classList.remove('holding');
        void this.open();
      }, HOLD_MS);
    };
    const cancel = () => {
      this.corner.classList.remove('holding');
      if (this.holdTimer) clearTimeout(this.holdTimer);
      this.holdTimer = null;
    };
    this.corner.addEventListener('pointerdown', start);
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) this.corner.addEventListener(ev, cancel);
    parent.appendChild(this.corner);

    this.panel = document.createElement('div');
    this.panel.className = 'parent';
    this.panel.hidden = true;
    this.panel.setAttribute('role', 'dialog');
    this.panel.setAttribute('aria-label', 'Rodičovské nastavenia');
    this.panel.addEventListener('pointerdown', (e) => e.stopPropagation());
    parent.appendChild(this.panel);
  }

  get isOpen(): boolean {
    return !this.panel.hidden;
  }

  /** The menu's buttons and the volume slider, for a controller's focus. */
  controls(): HTMLElement[] {
    return this.isOpen ? [...this.panel.querySelectorAll<HTMLElement>('[data-act]')] : [];
  }

  /** A controller holds the parent's gesture: the ring in the corner fills, as when a finger holds it. */
  showHold(on: boolean): void {
    this.corner.classList.toggle('holding', on);
  }

  async open(): Promise<void> {
    this.confirmClear = false;
    this.panel.hidden = false;
    this.h.opened();
    await this.render();
  }

  close(): void {
    this.recorder?.stop();
    this.panel.hidden = true;
    this.h.closed();
  }

  private async render(): Promise<void> {
    const s = await this.h.state();
    const left =
      s.remaining === Infinity
        ? 'vypnuté'
        : s.asleep
          ? 'metro spí'
          : `zostáva ${Math.max(0, Math.ceil(s.remaining / 60))} min`;
    const canRecord = VoiceRecorder.supported;
    this.panel.innerHTML = `
      <div class="parent-card">
        <header><h2>Pre rodiča</h2><button type="button" class="close" data-act="close" aria-label="Zavrieť">✕</button></header>
        <section>
          <h3>Koniec dňa: čas hrania <small>${left}</small></h3>
          <div class="seg">${PLAY_MINUTE_OPTIONS.map(
            (m) =>
              `<button type="button" data-act="minutes" data-v="${m}" aria-pressed="${s.playMinutes === m}">${m ? `${m} min` : 'vypnuté'}</button>`,
          ).join('')}</div>
          <p class="hint">Keď čas uplynie, na trati sa pomaly zotmie, vlak odíde do depa, zhasnú mu svetlá, potom svetlá v hale, povie „Good night!“ a ide spať (bez textu, s uspávankou). Vypnuté: hra nekončí.</p>
          <button type="button" class="wide" data-act="newday">${s.asleep ? 'Nový deň: pustiť metro znova' : 'Začať odznova (nový deň)'}</button>
        </section>
        <section>
          <h3>Režim hry</h3>
          <div class="seg">
            <button type="button" data-act="mode" data-v="trip" aria-pressed="${s.mode === 'trip'}">Výlet</button>
            <button type="button" data-act="mode" data-v="driver" aria-pressed="${s.mode === 'driver'}">Strojvodca</button>
          </div>
          <p class="hint">Výlet: všetko ide samo. Strojvodca: vlak ide medzi udalosťami sám, ale na štarte, pred červeným návestidlom a pred výhybkou zastaví a trpezlivo čaká, kým dieťa ťukne (zelené tlačidlo, návestidlo, smer výhybky). Po chvíli jemne napovie. Na začiatku hry si režim vyberá dieťa dvoma obrázkami.</p>
        </section>
        <section class="features">
          <h3>Novinky v hre</h3>
          ${FEATURES.map(feature(s.features)).join('')}
        </section>
        <section class="features lure">
          <h3>Lákanie do svetov</h3>
          <p class="hint">Jemné pozvánky do svetov, kam dieťa chodí menej. Nič nenúti: na každej výhybke stále vyberá dieťa a v obľúbenom svete nič nestratí.</p>
          ${LURE.map(feature(s.features)).join('')}
        </section>
        <section>
          <h3>Hlasitosť</h3>
          <input type="range" min="0" max="100" step="5" value="${Math.round(s.volume * 100)}" data-act="volume" aria-label="Hlasitosť" />
        </section>
        <section class="voice">
          <h3>Anglické slová</h3>
          <div class="seg">
            <button type="button" data-act="voice" data-v="on" aria-pressed="${s.voice}">Zapnuté</button>
            <button type="button" data-act="voice" data-v="off" aria-pressed="${!s.voice}">Vypnuté</button>
          </div>
          <p class="hint">Po ťuknutí hra po anglicky povie, čo dieťa vybralo: vlak, svet, zvieratko, výhybku, kameru či stanicu. Hovorí nahratý ženský hlas s britskou angličtinou, funguje aj bez internetu.</p>
          <button type="button" class="wide" data-act="voiceTest" ${s.voice ? '' : 'disabled'}>▶ Vypočuť ukážku</button>
        </section>
        <section>
          <h3>Hlásenia staníc</h3>
          <p class="hint">${
            canRecord
              ? 'Nahraj krátke hlásenie (do 8 s) pre stanicu v každom svete. Nahrávky ostávajú len v tomto zariadení. Bez nahrávky zaznie gong.'
              : 'Tento prehliadač nevie nahrávať zvuk. Na staniciach zaznie gong.'
          }</p>
          <ul class="rec">${this.worlds
            .map((w) => {
              const has = s.recorded.includes(w);
              const rec = this.recordingWorld === w;
              return `<li><span class="wicon">${WORLD_ICON[w]}</span>
                <button type="button" data-act="rec" data-w="${w}" class="${rec ? 'live' : ''}" ${canRecord ? '' : 'disabled'}>${rec ? '■ Stop' : has ? '● Znova' : '● Nahrať'}</button>
                <button type="button" data-act="play" data-w="${w}" ${has ? '' : 'disabled'} aria-label="Prehrať">▶</button>
                <button type="button" data-act="del" data-w="${w}" ${has ? '' : 'disabled'} aria-label="Vymazať">🗑</button></li>`;
            })
            .join('')}</ul>
        </section>
        <section>
          <h3>Grafika</h3>
          <div class="seg">${QUALITY.map(([q, label]) => `<button type="button" data-act="quality" data-v="${q}" aria-pressed="${s.quality === q}">${label}</button>`).join('')}</div>
          <p class="hint">Teraz ${s.fps} snímok za sekundu, rozlíšenie ${s.pixelRatio.toFixed(2)}×. Automaticky sa kvalita zníži, keď je iPad pomalý.</p>
        </section>
        <section>
          <h3>Postup v hre <small>${s.stickers} z ${s.stickersAll} nálepiek, ${s.trains} nových súprav</small></h3>
          <p class="hint">Album, odomknuté súpravy a objavené svety sa ukladajú len v tomto zariadení a prežijú aj aktualizáciu hry.</p>
          <button type="button" class="wide danger" data-act="clear">${this.confirmClear ? 'Naozaj vymazať celý postup?' : 'Vymazať postup (album, súpravy, svety)'}</button>
        </section>
        <footer>Ťuknutím na ✕ sa hra vráti dieťaťu. Verzia ${__APP_VERSION__}.</footer>
      </div>`;
    this.panel.querySelectorAll<HTMLElement>('[data-act]').forEach((el) => {
      const act = el.dataset.act!;
      if (act === 'volume') {
        el.addEventListener('input', () => this.h.setVolume(Number((el as HTMLInputElement).value) / 100));
        return;
      }
      el.addEventListener('click', () => void this.act(act, el));
    });
  }

  private async act(act: string, el: HTMLElement): Promise<void> {
    const w = el.dataset.w as WorldId | undefined;
    switch (act) {
      case 'close':
        this.close();
        return;
      case 'minutes':
        this.h.setPlayMinutes(Number(el.dataset.v));
        break;
      case 'quality':
        this.h.setQuality(el.dataset.v as Quality);
        break;
      case 'voice':
        this.h.setVoice(el.dataset.v === 'on');
        break;
      case 'voiceTest':
        this.h.testVoice();
        return;
      case 'mode':
        this.h.setMode(el.dataset.v as RideMode);
        break;
      case 'feature':
        this.h.setFeature(el.dataset.k as keyof Features, el.dataset.v === 'on');
        break;
      case 'newday':
        this.h.newDay();
        this.close();
        return;
      case 'clear':
        if (!this.confirmClear) {
          this.confirmClear = true;
          break;
        }
        this.confirmClear = false;
        this.h.resetProgress();
        break;
      case 'rec':
        if (!w) break;
        if (this.recordingWorld === w) {
          this.recorder?.stop();
          return;
        }
        await this.record(w);
        return;
      case 'play':
        if (w) await this.h.playRecording(w);
        return;
      case 'del':
        if (w) await this.h.deleteRecording(w);
        break;
      default:
        break;
    }
    await this.render();
  }

  private async record(w: WorldId): Promise<void> {
    this.recorder?.stop();
    const rec = new VoiceRecorder();
    this.recorder = rec;
    try {
      // The recording state and its Stop button show as soon as the microphone is on.
      const blob = await recordClip(rec, async () => {
        this.recordingWorld = w;
        await this.render();
      });
      if (blob && blob.size > 0) await this.h.saveRecording(w, blob);
    } catch {
      // Microphone denied or not available: keep the gong.
    }
    this.recordingWorld = null;
    if (this.isOpen) await this.render();
  }
}
