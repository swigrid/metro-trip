/*
 * At the start of a ride: two big pictures without text. The train driver
 * with a cap ("Strojvodca": the train waits for the child at a start, a red
 * signal and a junction) and the train under a cloud ("Výlet": everything
 * goes by itself). The one picked last wears a yellow ring. Picked by a tap
 * or by a controller; when nobody picks, the last one starts by itself.
 */
import type { RideMode } from '../core/save';
import { ICON } from './icons';

/** Nobody picks for this long: the ride starts in the mode picked last (milliseconds). */
const AUTO_START_MS = 25_000;

export class ModePicker {
  private readonly el: HTMLDivElement;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private last: RideMode = 'trip';

  constructor(
    parent: HTMLElement,
    private readonly onPick: (mode: RideMode) => void,
  ) {
    this.el = document.createElement('div');
    this.el.className = 'mode-picker';
    this.el.hidden = true;
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'Výber režimu');
    this.el.addEventListener('pointerdown', (e) => e.stopPropagation());
    const row = document.createElement('div');
    row.className = 'mode-row';
    for (const [mode, label] of [
      ['driver', 'Strojvodca'],
      ['trip', 'Výlet'],
    ] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ib mode';
      b.dataset.mode = mode;
      b.setAttribute('aria-label', label);
      b.innerHTML = ICON[mode];
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.pick(mode);
      });
      b.addEventListener('click', (e) => {
        if (e.detail === 0) this.pick(mode);
      });
      row.appendChild(b);
    }
    this.el.appendChild(row);
    parent.appendChild(this.el);
  }

  /** Showing and not yet on its way out (a press right after a pick already goes to the game). */
  get isOpen(): boolean {
    return !this.el.hidden && !this.el.classList.contains('closing');
  }

  /** The buttons, for a controller's focus. */
  get buttons(): HTMLElement[] {
    return [...this.el.querySelectorAll<HTMLElement>('.mode')];
  }

  /** The button of the mode picked last (where a controller's focus starts). */
  get lastButton(): HTMLElement | null {
    return this.el.querySelector<HTMLElement>(`.mode[data-mode="${this.last}"]`);
  }

  show(last: RideMode): void {
    this.last = last;
    for (const b of this.buttons) b.classList.toggle('last', b.dataset.mode === last);
    this.el.hidden = false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.pick(this.last), AUTO_START_MS);
  }

  private pick(mode: RideMode): void {
    if (this.el.hidden || this.el.classList.contains('closing')) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const b = this.el.querySelector<HTMLElement>(`.mode[data-mode="${mode}"]`);
    b?.classList.add('picked');
    this.el.classList.add('closing');
    setTimeout(() => {
      this.el.hidden = true;
      this.el.classList.remove('closing');
      b?.classList.remove('picked');
    }, 350);
    this.onPick(mode);
  }
}
