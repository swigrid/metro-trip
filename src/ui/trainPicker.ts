import type { WorldId } from '../core/types';
import type { TrainSet } from '../render/trainSets';
import { NEW_TRAIN } from '../render/trainLook';
import { steamIcon, trainIcon, WORLD_ICON } from './icons';
import { detailedIcon } from './trainArt';
import { WORKSHOP_ICON } from './workshop';

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
export const iconFor = (t: TrainSet): string =>
  NEW_TRAIN.on
    ? detailedIcon(t)
    : t.kind === 'steam'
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
      : trainIcon(hex(t.body), hex(t.accent), hex(t.stripe), t.style);

export interface DepotHandlers {
  pick(id: string): void;
  /** The child tapped a train that is still locked (it belongs to album page `world`). */
  locked(id: string, world: WorldId): void;
  opened(): void;
  closed?(): void;
  /** The workshop button in the depot: paint the chosen train, build a station. */
  workshop?(): void;
}

/** The depot closes by itself after this long without a tap. */
const IDLE_CLOSE_MS = 12_000;

/**
 * The depot: one button opens a hall with every train standing on its own
 * track, the metro trains, the steam trains and the special trains. A special
 * train stays a dark silhouette with its album page's world on it until that
 * page is full; a freshly unlocked one glows (and so does the depot button).
 */
export class TrainPicker {
  private readonly button: HTMLButtonElement;
  private readonly overlay: HTMLDivElement;
  private closeTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly picks = new Map<string, HTMLButtonElement>();
  private readonly workshopBtn: HTMLButtonElement;

  constructor(
    parent: HTMLElement,
    private readonly sets: readonly TrainSet[],
    current: string,
    /** The album page that unlocks a train (null for those there from the start). */
    private readonly pageOf: (id: string) => WorldId | null,
    /** Can the child ride it now? And is it newly unlocked? */
    private readonly owned: (id: string) => boolean,
    private readonly fresh: (id: string) => boolean,
    private readonly h: DepotHandlers,
  ) {
    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.className = 'ib train-btn';
    this.button.setAttribute('aria-label', 'Depo: vybrať súpravu');
    this.button.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.open();
    });
    this.button.addEventListener('click', (e) => {
      if (e.detail === 0) this.open();
    });
    parent.appendChild(this.button);

    this.overlay = document.createElement('div');
    this.overlay.className = 'picker depot';
    this.overlay.hidden = true;
    this.overlay.setAttribute('role', 'dialog');
    this.overlay.setAttribute('aria-label', 'Depo');
    this.overlay.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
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
      const page = pageOf(t.id);
      b.innerHTML = iconFor(t) + (page ? `<span class="page">${WORLD_ICON[page]}</span>` : '');
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.tapped(t.id);
      });
      b.addEventListener('click', (e) => {
        if (e.detail === 0) this.tapped(t.id);
      });
      row.appendChild(b);
      this.picks.set(t.id, b);
    }
    this.overlay.appendChild(row);
    this.workshopBtn = document.createElement('button');
    this.workshopBtn.type = 'button';
    this.workshopBtn.className = 'ib workshop-btn';
    this.workshopBtn.setAttribute('aria-label', 'Dielňa');
    this.workshopBtn.innerHTML = WORKSHOP_ICON.workshop;
    const toWorkshop = () => {
      this.close();
      this.h.workshop?.();
    };
    this.workshopBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      toWorkshop();
    });
    this.workshopBtn.addEventListener('click', (e) => {
      if (e.detail === 0) toWorkshop();
    });
    this.overlay.appendChild(this.workshopBtn);
    parent.appendChild(this.overlay);
    this.select(current);
    this.refresh();
  }

  private tapped(id: string): void {
    if (!this.owned(id)) {
      const b = this.picks.get(id)!;
      b.classList.remove('nope');
      void b.offsetWidth;
      b.classList.add('nope');
      this.touch();
      this.h.locked(id, this.pageOf(id)!);
      return;
    }
    this.select(id);
    this.h.pick(id);
    this.close();
  }

  select(id: string): void {
    const t = this.sets.find((s) => s.id === id) ?? this.sets[0]!;
    this.button.innerHTML = iconFor(t) + '<span class="new-star" aria-hidden="true"></span>';
    for (const b of this.picks.values()) b.setAttribute('aria-pressed', String(b.dataset.train === t.id));
    this.refresh();
  }

  /** Trains not in the game now: a locked special train of a world the parent switched off. */
  hidden: (id: string) => boolean = () => false;

  /** Show which trains are locked, and whether any is new (the depot button glows). */
  refresh(): void {
    let anyNew = false;
    for (const [id, b] of this.picks) {
      const own = this.owned(id);
      b.hidden = !own && this.hidden(id);
      const isNew = own && this.fresh(id);
      anyNew ||= isNew;
      b.classList.toggle('locked', !own);
      b.classList.toggle('fresh', isNew);
    }
    this.button.classList.toggle('has-new', anyNew);
  }

  get isOpen(): boolean {
    return !this.overlay.hidden;
  }

  open(): void {
    this.refresh();
    this.overlay.hidden = false;
    this.touch();
    this.h.opened();
  }

  /** Something happened in the depot: it stays open a while longer. */
  keepOpen(): void {
    this.touch();
  }

  private touch(): void {
    if (this.closeTimer) clearTimeout(this.closeTimer);
    this.closeTimer = setTimeout(() => this.close(), IDLE_CLOSE_MS);
  }

  close(): void {
    const was = this.isOpen;
    this.overlay.hidden = true;
    if (this.closeTimer) clearTimeout(this.closeTimer);
    // What was new has been seen now.
    this.refresh();
    if (was) this.h.closed?.();
  }

  /** The depot button, for the unlocked train to fly to. */
  get target(): HTMLElement {
    return this.button;
  }

  /** The parent switched the workshop off (or on). */
  setWorkshop(on: boolean): void {
    this.workshopBtn.hidden = !on;
  }

  setVisible(v: boolean): void {
    this.button.hidden = !v;
    if (!v) this.close();
  }
}
