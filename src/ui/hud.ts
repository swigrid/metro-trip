import type { DoorPrompt } from '../core/trainSim';

/** What the big button at the bottom asks for: the doors, or in the driver mode go and a red signal. */
export type BigPrompt = DoorPrompt | 'go' | 'signal';
import type { WorldId } from '../core/types';
import { CAM_MODES, type CamMode } from '../render/cameraRig';
import type { PxInsets, PxRect } from '../render/framing';
import { ICON, WORLD_ICON } from './icons';
import { PEEK } from '../core/lure';
import type { Rgb } from '../core/math';
import { WORLDS } from '../core/worlds';
import { STICKER_ART } from './stickers';

export type JunctionSide = 'left' | 'right';

export interface JunctionChoice {
  world: WorldId;
  /** Which way the track goes from the junction for this button. */
  arrow: 'left' | 'right' | 'straight';
  selected: boolean;
  /** A glimpse into the world peeks out from behind the button (lure.ts). */
  peek?: boolean;
}

const css = (c: Rgb) => `rgb(${[c.r, c.g, c.b].map((v) => Math.round(v * 255)).join(' ')})`;

/**
 * A little window shaped like a tunnel's mouth, with the world's sky and
 * ground (or water) and its thing moving in it: the dolphin leaps, the palm
 * sways, the monkey swings.
 */
function peekHtml(world: WorldId): string {
  const env = WORLDS[world].env;
  const wet = world === 'sea' || world === 'harbor';
  const { art, move } = PEEK[world];
  return (
    `<span class="window" style="--sky:${css(env.skyTop)};--sky2:${css(env.skyHorizon)};` +
    `--floor:${css(wet ? env.water : env.ground)}"><span class="thing ${move}">${STICKER_ART[art]}</span></span>`
  );
}

const PROMPT_LABEL: Record<BigPrompt, string> = {
  open: 'Otvoriť dvere',
  close: 'Zatvoriť dvere',
  go: 'Pustiť vlak',
  signal: 'Návestidlo na zelenú',
};
const PROMPT_ICON: Record<BigPrompt, string> = {
  open: ICON.doorsOpen,
  close: ICON.doorsClose,
  go: ICON.go,
  signal: ICON.signal,
};

export interface HudHandlers {
  stop(): void;
  horn(): void;
  camera(mode: CamMode): void;
  junction(side: JunctionSide): void;
  /** The wiggling door button at a station (open or close, whichever shows). */
  door(): void;
  anyTouch(): void;
}

const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls: string,
  parent?: HTMLElement,
): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.className = cls;
  parent?.appendChild(e);
  return e;
};

/** Pictogram-only controls drawn over the 3D view. */
export class Hud {
  readonly root: HTMLDivElement;
  private readonly stopBtn: HTMLButtonElement;
  private readonly hornBtn: HTMLButtonElement;
  private readonly cams: HTMLDivElement;
  private readonly safeProbe: HTMLDivElement;
  /** Set when buttons appear or disappear, so the camera can frame around them again. */
  layoutChanged = true;
  private readonly camBtns = new Map<CamMode, HTMLButtonElement>();
  private readonly junction: Record<JunctionSide, HTMLButtonElement>;
  private readonly peeks: Record<JunctionSide, HTMLDivElement>;
  private readonly worldsEl: HTMLDivElement;
  private readonly worldEls = new Map<WorldId, HTMLSpanElement>();
  private readonly soundHint: HTMLDivElement;
  private readonly doorBtn: HTMLButtonElement;
  private readonly doorDisc: HTMLSpanElement;
  private junctionKey = '';
  private doorKey = '';

  constructor(parent: HTMLElement, worlds: readonly WorldId[], h: HudHandlers) {
    this.root = el('div', 'hud', parent);
    this.worldsEl = el('div', 'worlds', this.root);
    this.worldsEl.setAttribute('role', 'img');
    this.worldsEl.setAttribute('aria-label', 'Objavené svety');
    for (const w of worlds) {
      // A side world (the Christmas world) is a small badge on the corner of the world it is
      // reached from (one of the first four, so the same cell on wide and narrow screens).
      const from = WORLDS[w].from;
      const at = from ? worlds.indexOf(from) : -1;
      const s = el('span', at >= 0 && at < 4 ? 'world side' : 'world', this.worldsEl);
      if (at >= 0 && at < 4) s.style.gridArea = `1 / ${at + 1} / 2 / ${at + 2}`;
      s.innerHTML = WORLD_ICON[w];
      s.dataset.world = w;
      this.worldEls.set(w, s);
    }

    this.junction = {
      left: this.button('junction left', 'Výhybka vľavo', () => h.junction('left')),
      right: this.button('junction right', 'Výhybka vpravo', () => h.junction('right')),
    };
    for (const j of Object.values(this.junction)) j.hidden = true;
    // The glimpses behind the junction buttons: a tap on one picks that way too.
    const peek = (side: JunctionSide) => {
      const p = el('div', `junction-peek ${side}`, this.root);
      p.hidden = true;
      p.setAttribute('aria-hidden', 'true');
      p.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        h.junction(side);
      });
      // Behind its button.
      this.root.insertBefore(p, this.junction[side]);
      return p;
    };
    this.peeks = { left: peek('left'), right: peek('right') };

    // At a station: one big wiggling button, first to open the doors, then to close them.
    this.doorBtn = this.button('doorbtn', 'Otvoriť dvere', () => h.door());
    this.doorDisc = el('span', 'disc', this.doorBtn);
    this.doorBtn.hidden = true;

    this.stopBtn = this.button('stopgo stop', 'Zastaviť', () => h.stop());
    this.stopBtn.innerHTML = ICON.stop;
    this.hornBtn = this.button('horn', 'Zatrúbiť', () => h.horn());
    this.setHorn('metro');

    const cams = el('div', 'cams', this.root);
    this.cams = cams;
    cams.setAttribute('role', 'group');
    cams.setAttribute('aria-label', 'Kamera');
    const labels: Record<CamMode, string> = {
      chase: 'Za vlakom',
      side: 'Zboku',
      cab: 'Z kabíny',
      bird: 'Z výšky',
    };
    for (const m of CAM_MODES) {
      const b = this.button('cam', labels[m], () => h.camera(m), cams);
      b.innerHTML = ICON[m];
      b.dataset.cam = m;
      this.camBtns.set(m, b);
    }
    this.setCamera('chase');

    this.soundHint = el('div', 'sound-hint', this.root);
    this.soundHint.innerHTML = ICON.sound;
    this.safeProbe = el('div', 'safe-probe', this.root);

    // The first touch anywhere unlocks sound (browser rule).
    const unlock = () => h.anyTouch();
    window.addEventListener('pointerdown', unlock, { capture: true });
    window.addEventListener('touchend', unlock, { capture: true });
  }

  private button(
    cls: string,
    label: string,
    onTap: () => void,
    parent: HTMLElement = this.root,
  ): HTMLButtonElement {
    const b = el('button', `ib ${cls}`, parent);
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      b.classList.add('pressed');
      onTap();
    });
    const release = () => b.classList.remove('pressed');
    b.addEventListener('pointerup', release);
    b.addEventListener('pointerleave', release);
    b.addEventListener('pointercancel', release);
    // Keyboard / switch access.
    b.addEventListener('click', (e) => {
      if (e.detail === 0) onTap();
    });
    return b;
  }

  /** Horn pictogram: an air horn for the metro, a steam whistle for steam trains. */
  setHorn(kind: 'metro' | 'steam'): void {
    this.hornBtn.innerHTML = kind === 'steam' ? ICON.whistle : ICON.horn;
    this.hornBtn.dataset.kind = kind;
  }

  /** Safe-area insets (notch, Dynamic Island, home indicator) in CSS pixels. */
  safeInsets(): PxInsets {
    const cs = getComputedStyle(this.safeProbe);
    const px = (v: string) => parseFloat(v) || 0;
    return {
      left: px(cs.paddingLeft),
      right: px(cs.paddingRight),
      top: px(cs.paddingTop),
      bottom: px(cs.paddingBottom),
    };
  }

  /** Where the buttons are, so the camera keeps the train out from under them. */
  buttonRects(): PxRect[] {
    const out: PxRect[] = [];
    const add = (e: Element | null, soft = false) => {
      if (!e) return;
      const r = e.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return;
      out.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom, ...(soft ? { soft } : {}) });
    };
    add(this.stopBtn);
    add(this.hornBtn);
    add(this.cams);
    add(this.worldsEl);
    add(this.root.querySelector('.train-btn'));
    add(this.root.querySelector('.album-btn'));
    // Travellers riding along: their badges stay as long as they ride.
    add(this.root.querySelector('.riders'));
    // The door button stays until it is tapped: the doors must never hide under it.
    if (!this.doorBtn.hidden) add(this.doorBtn);
    // Junction buttons show only for a few seconds: keep the view clear of them when possible.
    if (!this.junction.left.hidden) {
      add(this.junction.left, true);
      add(this.junction.right, true);
    }
    return out;
  }

  soundReady(): void {
    this.soundHint.classList.add('gone');
  }

  setStopped(held: boolean): void {
    this.stopBtn.innerHTML = held ? ICON.go : ICON.stop;
    this.stopBtn.className = `ib stopgo ${held ? 'go' : 'stop'}`;
    this.stopBtn.setAttribute('aria-label', held ? 'Pokračovať' : 'Zastaviť');
  }

  /**
   * The door button for a station: `open`, `close` or hidden (`null`).
   * `urgent` makes it shake harder after the child has not tapped for a while.
   */
  showDoor(prompt: BigPrompt | null, urgent = false): void {
    const key = prompt ? `${prompt}:${urgent}` : '';
    if (key === this.doorKey) return;
    const kindChanged = key.split(':')[0] !== this.doorKey.split(':')[0];
    this.doorKey = key;
    const b = this.doorBtn;
    if (kindChanged) this.layoutChanged = true;
    // A tap hides it at once, before the finger lifts: do not keep it pressed.
    b.classList.remove('pressed');
    if (!prompt) {
      b.hidden = true;
      return;
    }
    b.dataset.door = prompt;
    for (const k of ['open', 'close', 'go', 'signal'] as const) b.classList.toggle(k, prompt === k);
    b.classList.toggle('urgent', urgent);
    b.setAttribute('aria-label', PROMPT_LABEL[prompt]);
    if (kindChanged) this.doorDisc.innerHTML = PROMPT_ICON[prompt];
    b.hidden = false;
  }

  setCamera(mode: CamMode): void {
    for (const [m, b] of this.camBtns) b.setAttribute('aria-pressed', String(m === mode));
  }

  /** The driver mode: the train waits at the junction for the child, its buttons wiggle harder. */
  junctionUrgent(on: boolean): void {
    for (const b of Object.values(this.junction)) b.classList.toggle('urgent', on);
  }

  /** The worlds peeking out from behind the junction buttons now. */
  get peeking(): WorldId[] {
    return Object.values(this.peeks)
      .filter((p) => !p.hidden)
      .map((p) => p.dataset.world as WorldId);
  }

  /** The junction's two buttons are showing. */
  get junctionShown(): boolean {
    return !this.junction.left.hidden;
  }

  /** Show the two junction buttons; `null` hides them. */
  showJunction(choices: Record<JunctionSide, JunctionChoice> | null): void {
    if (!choices) {
      if (this.junctionKey) {
        this.junction.left.hidden = this.junction.right.hidden = true;
        this.peeks.left.hidden = this.peeks.right.hidden = true;
        this.junctionKey = '';
        this.layoutChanged = true;
      }
      return;
    }
    const key = (['left', 'right'] as const)
      .map((s) => `${choices[s].world}:${choices[s].arrow}:${choices[s].selected}:${!!choices[s].peek}`)
      .join('|');
    if (key === this.junctionKey) return;
    if (!this.junctionKey) this.layoutChanged = true;
    this.junctionKey = key;
    for (const side of ['left', 'right'] as const) {
      const c = choices[side];
      const b = this.junction[side];
      const arrow =
        c.arrow === 'left' ? ICON.arrowLeft : c.arrow === 'right' ? ICON.arrowRight : ICON.arrowStraight;
      b.innerHTML = `${WORLD_ICON[c.world]}<span class="arrow">${arrow}</span>`;
      b.dataset.world = c.world;
      b.classList.toggle('sel', c.selected);
      b.setAttribute('aria-pressed', String(c.selected));
      b.hidden = false;
      const p = this.peeks[side];
      if (c.peek && p.dataset.world !== c.world) p.innerHTML = peekHtml(c.world);
      p.dataset.world = c.peek ? c.world : '';
      p.classList.toggle('sel', c.selected);
      p.hidden = !c.peek;
    }
  }

  setWorlds(
    visited: (w: WorldId) => boolean,
    current: WorldId,
    open: (w: WorldId) => boolean = () => true,
    shown: (w: WorldId) => boolean = () => true,
  ): void {
    for (const [w, s] of this.worldEls) {
      s.classList.toggle('on', visited(w));
      s.classList.toggle('here', w === current);
      s.classList.toggle('locked', !open(w));
      // A world the parent switched off is not in the row at all.
      s.hidden = !shown(w);
    }
  }

  /** A world has just opened: its icon in the row grows and glows. */
  openWorld(w: WorldId): void {
    const s = this.worldEls.get(w);
    if (!s) return;
    s.classList.remove('opened');
    void s.offsetWidth;
    s.classList.add('opened');
  }

  popWorld(w: WorldId): void {
    const s = this.worldEls.get(w);
    if (!s) return;
    s.classList.remove('pop');
    void s.offsetWidth;
    s.classList.add('pop');
  }
}
