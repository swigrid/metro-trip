import type { WorldId } from '../core/types';
import { CAM_MODES, type CamMode } from '../render/cameraRig';
import { ICON, WORLD_ICON } from './icons';

export type JunctionSide = 'left' | 'right';

export interface JunctionChoice {
  world: WorldId;
  /** Which way the track goes from the junction for this button. */
  arrow: 'left' | 'right' | 'straight';
  selected: boolean;
}

export interface HudHandlers {
  stop(): void;
  camera(mode: CamMode): void;
  junction(side: JunctionSide): void;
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
  private readonly camBtns = new Map<CamMode, HTMLButtonElement>();
  private readonly junction: Record<JunctionSide, HTMLButtonElement>;
  private readonly worldsEl: HTMLDivElement;
  private readonly worldEls = new Map<WorldId, HTMLSpanElement>();
  private readonly soundHint: HTMLDivElement;
  private junctionKey = '';

  constructor(parent: HTMLElement, worlds: readonly WorldId[], h: HudHandlers) {
    this.root = el('div', 'hud', parent);
    this.worldsEl = el('div', 'worlds', this.root);
    this.worldsEl.setAttribute('role', 'img');
    this.worldsEl.setAttribute('aria-label', 'Objavené svety');
    for (const w of worlds) {
      const s = el('span', 'world', this.worldsEl);
      s.innerHTML = WORLD_ICON[w];
      this.worldEls.set(w, s);
    }

    this.junction = {
      left: this.button('junction left', 'Výhybka vľavo', () => h.junction('left')),
      right: this.button('junction right', 'Výhybka vpravo', () => h.junction('right')),
    };
    for (const j of Object.values(this.junction)) j.hidden = true;

    this.stopBtn = this.button('stopgo stop', 'Zastaviť', () => h.stop());
    this.stopBtn.innerHTML = ICON.stop;

    const cams = el('div', 'cams', this.root);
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
    // Gentle hint to turn the iPad sideways (the game still runs upright).
    const rotate = el('div', 'rotate-hint', this.root);
    rotate.innerHTML = ICON.rotate;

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

  soundReady(): void {
    this.soundHint.classList.add('gone');
  }

  setStopped(held: boolean): void {
    this.stopBtn.innerHTML = held ? ICON.go : ICON.stop;
    this.stopBtn.className = `ib stopgo ${held ? 'go' : 'stop'}`;
    this.stopBtn.setAttribute('aria-label', held ? 'Pokračovať' : 'Zastaviť');
  }

  setCamera(mode: CamMode): void {
    for (const [m, b] of this.camBtns) b.setAttribute('aria-pressed', String(m === mode));
  }

  /** Show the two junction buttons; `null` hides them. */
  showJunction(choices: Record<JunctionSide, JunctionChoice> | null): void {
    if (!choices) {
      if (this.junctionKey) {
        this.junction.left.hidden = this.junction.right.hidden = true;
        this.junctionKey = '';
      }
      return;
    }
    const key = (['left', 'right'] as const)
      .map((s) => `${choices[s].world}:${choices[s].arrow}:${choices[s].selected}`)
      .join('|');
    if (key === this.junctionKey) return;
    this.junctionKey = key;
    for (const side of ['left', 'right'] as const) {
      const c = choices[side];
      const b = this.junction[side];
      const arrow =
        c.arrow === 'left' ? ICON.arrowLeft : c.arrow === 'right' ? ICON.arrowRight : ICON.arrowStraight;
      b.innerHTML = `${WORLD_ICON[c.world]}<span class="arrow">${arrow}</span>`;
      b.classList.toggle('sel', c.selected);
      b.setAttribute('aria-pressed', String(c.selected));
      b.hidden = false;
    }
  }

  setWorlds(visited: (w: WorldId) => boolean, current: WorldId): void {
    for (const [w, s] of this.worldEls) {
      s.classList.toggle('on', visited(w));
      s.classList.toggle('here', w === current);
    }
  }

  popWorld(w: WorldId): void {
    const s = this.worldEls.get(w);
    if (!s) return;
    s.classList.remove('pop');
    void s.offsetWidth;
    s.classList.add('pop');
  }
}
