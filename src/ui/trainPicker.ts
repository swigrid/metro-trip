import type { TrainSet } from '../render/trainSets';
import { steamIcon, trainIcon } from './icons';

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
export const iconFor = (t: TrainSet): string =>
  t.kind === 'steam'
    ? steamIcon(
        {
          boiler: hex(t.boiler),
          smokebox: hex(t.smokebox),
          cab: hex(t.cab),
          trim: hex(t.trim),
          wheels: hex(t.wheels),
        },
        t.chimney,
        t.cowcatcher,
      )
    : trainIcon(hex(t.body), hex(t.accent), hex(t.stripe));

/** Pictogram train picker: one button opens the metro trains and the steam trains. */
export class TrainPicker {
  private readonly button: HTMLButtonElement;
  private readonly overlay: HTMLDivElement;
  private closeTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    parent: HTMLElement,
    private readonly sets: readonly TrainSet[],
    current: string,
    private readonly onPick: (id: string) => void,
  ) {
    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.className = 'ib train-btn';
    this.button.setAttribute('aria-label', 'Vybrať súpravu');
    this.button.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.open();
    });
    parent.appendChild(this.button);

    this.overlay = document.createElement('div');
    this.overlay.className = 'picker';
    this.overlay.hidden = true;
    this.overlay.addEventListener('pointerdown', (e) => {
      if (e.target === this.overlay) this.close();
    });
    const row = document.createElement('div');
    row.className = 'picker-row';
    for (const t of sets) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `ib pick ${t.kind}`;
      b.dataset.train = t.id;
      b.setAttribute('aria-label', `Súprava ${t.id}`);
      b.innerHTML = iconFor(t);
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.select(t.id);
        this.onPick(t.id);
        this.close();
      });
      row.appendChild(b);
    }
    this.overlay.appendChild(row);
    parent.appendChild(this.overlay);
    this.select(current);
  }

  select(id: string): void {
    const t = this.sets.find((s) => s.id === id) ?? this.sets[0]!;
    this.button.innerHTML = iconFor(t);
    for (const b of this.overlay.querySelectorAll<HTMLButtonElement>('.pick'))
      b.setAttribute('aria-pressed', String(b.dataset.train === t.id));
  }

  open(): void {
    this.overlay.hidden = false;
    if (this.closeTimer) clearTimeout(this.closeTimer);
    this.closeTimer = setTimeout(() => this.close(), 9000);
  }

  close(): void {
    this.overlay.hidden = true;
    if (this.closeTimer) clearTimeout(this.closeTimer);
  }

  setVisible(v: boolean): void {
    this.button.hidden = !v;
    if (!v) this.close();
  }
}
