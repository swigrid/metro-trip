/*
 * Parent menu. Hidden behind holding the top-right corner for 3 seconds.
 * Short Slovak labels are fine here: it is for the parent, not the child.
 */
import { VoiceRecorder } from '../audio/recordings';
import { PLAY_MINUTE_OPTIONS, type Quality, type VoiceRate } from '../core/save';
import type { WorldId } from '../core/types';
import { WORLD_ICON } from './icons';

export const HOLD_MS = 3000;

declare const __APP_VERSION__: string;

export interface ParentState {
  playMinutes: number;
  volume: number;
  quality: Quality;
  /** English words on taps, how fast, and the device voice that says them (null: none). */
  voice: boolean;
  voiceRate: VoiceRate;
  voiceName: string | null;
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
  setVoiceRate(r: VoiceRate): void;
  /** Say a sample word so the parent hears the voice and speed. */
  testVoice(): void;
  clearDiscoveries(): void;
  newDay(): void;
  saveRecording(w: WorldId, blob: Blob): Promise<void>;
  playRecording(w: WorldId): Promise<void>;
  deleteRecording(w: WorldId): Promise<void>;
  opened(): void;
  closed(): void;
}

const VOICE_RATE: [VoiceRate, string][] = [
  ['normal', 'Normálna rýchlosť'],
  ['slow', 'Pomalá rýchlosť'],
];

/** Where iOS and iPadOS keep extra voices (Slovak system language). */
const VOICE_SETTINGS = 'Nastavenia → Prístupnosť → Hovorený obsah → Hlasy → Angličtina';

const escapeHtml = (t: string): string => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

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
        ? 'bez limitu'
        : s.asleep
          ? 'metro spí'
          : `zostáva ${Math.max(0, Math.ceil(s.remaining / 60))} min`;
    const canRecord = VoiceRecorder.supported;
    this.panel.innerHTML = `
      <div class="parent-card">
        <header><h2>Pre rodiča</h2><button type="button" class="close" data-act="close" aria-label="Zavrieť">✕</button></header>
        <section>
          <h3>Dĺžka hrania <small>${left}</small></h3>
          <div class="seg">${PLAY_MINUTE_OPTIONS.map(
            (m) =>
              `<button type="button" data-act="minutes" data-v="${m}" aria-pressed="${s.playMinutes === m}">${m ? `${m} min` : 'bez limitu'}</button>`,
          ).join('')}</div>
          <p class="hint">Keď čas uplynie, metro dôjde do depa a ide spať.</p>
          <button type="button" class="wide" data-act="newday">${s.asleep ? 'Nový deň: pustiť metro znova' : 'Začať odznova (nový deň)'}</button>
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
          <div class="seg">${VOICE_RATE.map(
            ([r, label]) =>
              `<button type="button" data-act="voiceRate" data-v="${r}" aria-pressed="${s.voiceRate === r}" ${s.voice ? '' : 'disabled'}>${label}</button>`,
          ).join('')}</div>
          <p class="hint">Po ťuknutí hra po anglicky povie, čo dieťa vybralo: vlak, svet, zvieratko, výhybku, kameru či stanicu. ${
            s.voiceName
              ? `Hovorí hlas zariadenia ${escapeHtml(s.voiceName)}. Krajší hlas stiahneš cez ${VOICE_SETTINGS} (napríklad Daniel alebo Serena vo vylepšenej kvalite).`
              : `Toto zariadenie zatiaľ nemá anglický hlas, hra bude bez slov. Hlas stiahneš cez ${VOICE_SETTINGS}.`
          }</p>
          <button type="button" class="wide" data-act="voiceTest" ${s.voice && s.voiceName ? '' : 'disabled'}>▶ Vypočuť ukážku</button>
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
          <h3>Objavené svety</h3>
          <button type="button" class="wide danger" data-act="clear">${this.confirmClear ? 'Naozaj vymazať objavy?' : 'Vymazať objavy'}</button>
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
      case 'voiceRate':
        this.h.setVoiceRate(el.dataset.v as VoiceRate);
        break;
      case 'voiceTest':
        this.h.testVoice();
        return;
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
        this.h.clearDiscoveries();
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
      const result = await rec.start();
      this.recordingWorld = w;
      await this.render();
      const blob = await result;
      if (blob && blob.size > 0) await this.h.saveRecording(w, blob);
    } catch {
      // Microphone denied or not available: keep the gong.
    }
    this.recordingWorld = null;
    if (this.isOpen) await this.render();
  }
}
