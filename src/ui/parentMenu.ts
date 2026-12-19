/*
 * Parent menu. Hidden behind holding the top-right corner for 3 seconds.
 * Its texts are for the parent, not the child: in the device's language
 * (Slovak, Czech, else English, see parentTexts.ts). Anything that asks the
 * device for a permission (the microphone) or leaves the game waits behind
 * the parental gate (parentGate.ts).
 */
import { recordClip, VoiceRecorder } from '../audio/recordings';
import { STORE } from '../core/edition';
import { PLAY_MINUTE_OPTIONS, type Features, type Quality, type RideMode } from '../core/save';
import type { WorldId } from '../core/types';
import { lang } from './i18n';
import { WORLD_ICON } from './icons';
import { GateTask, type GateKey } from './parentGate';
import { APP_PRIVACY, LICENSES, MIT_TEXT, PARENT_TEXTS, type ParentTexts } from './parentTexts';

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
  /** The save as stored, to hand over to the app (null when there is none). */
  exportSave(): string | null;
  saveRecording(w: WorldId, blob: Blob): Promise<void>;
  playRecording(w: WorldId): Promise<void>;
  deleteRecording(w: WorldId): Promise<void>;
  opened(): void;
  closed(): void;
}

/** The parent's switches for new parts of the game, in the order shown. */
const FEATURES: (keyof Features)[] = [
  'passengers',
  'seek',
  'workshop',
  'christmas',
  'scenic',
  'unlockWorlds',
];
/** The switches of the luring into other worlds (see core/lure.ts). */
const LURE: (keyof Features)[] = ['peek', 'friend', 'pull', 'grow'];
const QUALITIES: Quality[] = ['auto', 'high', 'low'];

/** One switch: its name, on and off, and what it does. */
const feature = (t: ParentTexts, on: Features) => (key: keyof Features) =>
  `<div class="feature"><div class="seg">
              <span class="fname">${t.feature[key][0]}</span>
              <button type="button" data-act="feature" data-k="${key}" data-v="on" aria-pressed="${on[key]}">${t.on}</button>
              <button type="button" data-act="feature" data-k="${key}" data-v="off" aria-pressed="${!on[key]}">${t.offSwitch}</button>
            </div><p class="hint">${t.feature[key][1]}</p></div>`;

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

export class ParentMenu {
  private readonly corner: HTMLDivElement;
  private readonly panel: HTMLDivElement;
  private holdTimer: ReturnType<typeof setTimeout> | null = null;
  private recorder: VoiceRecorder | null = null;
  private recordingWorld: WorldId | null = null;
  private confirmClear = false;
  private readonly t: ParentTexts = PARENT_TEXTS[lang()];
  /** The grown-up's task on screen, and what waits for it to be solved. */
  private gate: { task: GateTask; then: () => Promise<void> } | null = null;
  /** The task was solved since the menu opened. */
  private gateOpen = false;
  /** The licences' full text is unfolded. */
  private showLicenses = false;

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
    this.panel.setAttribute('aria-label', this.t.dialog);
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
    this.gate = null;
    this.gateOpen = false;
    this.showLicenses = false;
    this.panel.hidden = false;
    this.h.opened();
    await this.render();
  }

  close(): void {
    this.recorder?.stop();
    this.gate = null;
    this.gateOpen = false;
    this.panel.hidden = true;
    this.h.closed();
  }

  /**
   * Run `then` once a grown-up has solved the gate's task (right away when
   * it was solved since the menu opened).
   */
  private async behindGate(then: () => Promise<void>): Promise<void> {
    if (this.gateOpen) return then();
    this.gate = { task: new GateTask(), then };
    await this.render();
  }

  private renderGate(g: GateTask): void {
    const t = this.t;
    const keys: GateKey[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 'erase', 0];
    this.panel.innerHTML = `
      <div class="parent-card gate">
        <header><h2>${t.gateTitle}</h2><button type="button" class="close" data-act="gateCancel" aria-label="${t.gateCancel}">✕</button></header>
        <p class="gate-ask">${t.gateAsk(g.words(lang()))}</p>
        <p class="gate-typed" aria-live="polite">${g.typed.padEnd(2, '_').split('').join(' ')}</p>
        <p class="hint gate-wrong" ${g.wrong ? '' : 'hidden'}>${t.gateWrong}</p>
        <div class="gate-keys">${keys
          .map((k) =>
            k === 'erase'
              ? `<button type="button" data-act="gateKey" data-v="erase" aria-label="${t.gateErase}">⌫</button>`
              : `<button type="button" data-act="gateKey" data-v="${k}">${k}</button>`,
          )
          .join('')}</div>
        <button type="button" class="wide" data-act="gateCancel">${t.gateCancel}</button>
      </div>`;
  }

  private async render(): Promise<void> {
    if (this.gate) {
      this.renderGate(this.gate.task);
      this.bind();
      return;
    }
    const t = this.t;
    const s = await this.h.state();
    const left =
      s.remaining === Infinity
        ? t.off
        : s.asleep
          ? t.asleep
          : t.left(Math.max(0, Math.ceil(s.remaining / 60)));
    const canRecord = VoiceRecorder.supported;
    const licenses = LICENSES.filter((l) => (STORE ? !l.web : !l.store));
    this.panel.innerHTML = `
      <div class="parent-card">
        <header><h2>${t.title}</h2><button type="button" class="close" data-act="close" aria-label="${t.close}">✕</button></header>
        <section>
          <h3>${t.dayTitle} <small>${left}</small></h3>
          <div class="seg">${PLAY_MINUTE_OPTIONS.map(
            (m) =>
              `<button type="button" data-act="minutes" data-v="${m}" aria-pressed="${s.playMinutes === m}">${t.minutes(m)}</button>`,
          ).join('')}</div>
          <p class="hint">${t.dayHint}</p>
          <button type="button" class="wide" data-act="newday">${s.asleep ? t.newDayAsleep : t.newDay}</button>
        </section>
        <section>
          <h3>${t.modeTitle}</h3>
          <div class="seg">
            <button type="button" data-act="mode" data-v="trip" aria-pressed="${s.mode === 'trip'}">${t.trip}</button>
            <button type="button" data-act="mode" data-v="driver" aria-pressed="${s.mode === 'driver'}">${t.driver}</button>
          </div>
          <p class="hint">${t.modeHint}</p>
        </section>
        <section class="features">
          <h3>${t.featuresTitle}</h3>
          ${FEATURES.map(feature(t, s.features)).join('')}
        </section>
        <section class="features lure">
          <h3>${t.lureTitle}</h3>
          <p class="hint">${t.lureHint}</p>
          ${LURE.map(feature(t, s.features)).join('')}
        </section>
        <section>
          <h3>${t.volume}</h3>
          <input type="range" min="0" max="100" step="5" value="${Math.round(s.volume * 100)}" data-act="volume" aria-label="${t.volume}" />
        </section>
        <section class="voice">
          <h3>${t.voiceTitle}</h3>
          <div class="seg">
            <button type="button" data-act="voice" data-v="on" aria-pressed="${s.voice}">${t.on}</button>
            <button type="button" data-act="voice" data-v="off" aria-pressed="${!s.voice}">${t.offSwitch}</button>
          </div>
          <p class="hint">${t.voiceHint}</p>
          <button type="button" class="wide" data-act="voiceTest" ${s.voice ? '' : 'disabled'}>${t.voiceTest}</button>
        </section>
        <section>
          <h3>${t.recTitle}</h3>
          <p class="hint">${canRecord ? `${t.recHint}${this.gateOpen ? '' : ` ${t.recGate}`}` : t.recNone}</p>
          <ul class="rec">${this.worlds
            .map((w) => {
              const has = s.recorded.includes(w);
              const rec = this.recordingWorld === w;
              return `<li><span class="wicon">${WORLD_ICON[w]}</span>
                <button type="button" data-act="rec" data-w="${w}" class="${rec ? 'live' : ''}" ${canRecord ? '' : 'disabled'}>${rec ? t.recStop : has ? t.recAgain : t.rec}</button>
                <button type="button" data-act="play" data-w="${w}" ${has ? '' : 'disabled'} aria-label="${t.play}">▶</button>
                <button type="button" data-act="del" data-w="${w}" ${has ? '' : 'disabled'} aria-label="${t.del}">🗑</button></li>`;
            })
            .join('')}</ul>
        </section>
        <section>
          <h3>${t.qualityTitle}</h3>
          <div class="seg">${QUALITIES.map((q) => `<button type="button" data-act="quality" data-v="${q}" aria-pressed="${s.quality === q}">${t.quality[q]}</button>`).join('')}</div>
          <p class="hint">${t.qualityHint(s.fps, s.pixelRatio.toFixed(2))}</p>
        </section>
        <section>
          <h3>${t.progressTitle} <small>${t.progressSmall(s.stickers, s.stickersAll, s.trains)}</small></h3>
          <p class="hint">${t.progressHint}</p>
          <button type="button" class="wide danger" data-act="clear">${this.confirmClear ? t.clearSure : t.clear}</button>
          ${
            STORE
              ? ''
              : `<p class="hint">${t.toAppHint}</p><button type="button" class="wide" data-act="toApp">${t.toApp}</button>`
          }
        </section>
        <section class="privacy">
          <h3>${t.privacyTitle}</h3>
          <p class="hint">${STORE ? APP_PRIVACY[lang()] : t.privacy}</p>
          <p class="hint">${t.privacyMore}</p>
          <button type="button" class="wide" data-act="licenses" aria-expanded="${this.showLicenses}">${t.licenses} ${this.showLicenses ? '▴' : '▾'}</button>
          ${
            this.showLicenses
              ? `<div class="licenses"><p class="hint">${t.licensesIntro}</p><ul>${licenses
                  .map((l) => `<li><b>${escape(l.name)}</b>: ${escape(l.notice)}</li>`)
                  .join('')}</ul><p class="hint mit">${escape(MIT_TEXT)}</p></div>`
              : ''
          }
        </section>
        <footer>${t.footer(__APP_VERSION__)}</footer>
      </div>`;
    this.bind();
  }

  private bind(): void {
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
      case 'gateKey': {
        const g = this.gate;
        if (!g) break;
        const v = el.dataset.v === 'erase' ? 'erase' : Number(el.dataset.v);
        if (g.task.press(v)) {
          this.gate = null;
          this.gateOpen = true;
          await g.then();
          return;
        }
        break;
      }
      case 'gateCancel':
        this.gate = null;
        break;
      case 'licenses':
        this.showLicenses = !this.showLicenses;
        break;
      case 'toApp':
        // It leaves the game for the app: behind the grown-up's task, like every way out.
        await this.behindGate(async () => {
          const save = this.h.exportSave();
          if (save) location.href = `metrotrip://import?save=${encodeURIComponent(save)}`;
          await this.render();
        });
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
        // The microphone asks the device for a permission: a grown-up's task first.
        await this.behindGate(() => this.record(w));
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
