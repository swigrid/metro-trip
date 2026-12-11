/*
 * The sticker album: a button in the top corner opens a book with a page for
 * every world. Stickers the child has are in colour, the others are dark
 * silhouettes; a tap on a sticker says its English word. At the foot of each
 * page waits its special train (stickers unlock it, see save.ts TRAIN_AT).
 * Pictograms only. The ride goes on behind the open album.
 */
import { STICKERS, type StickerId } from '../core/album';
import type { WorldId } from '../core/types';
import { ICON, WORLD_ICON } from './icons';
import { STICKER_ART } from './stickers';

export interface AlbumHandlers {
  /** The child tapped a sticker they have: say its word. */
  sticker(id: StickerId): void;
  /** The child tapped the special train at the foot of a page. */
  train(world: WorldId): void;
  opened(): void;
  closed(): void;
}

export interface AlbumState {
  have: ReadonlySet<string>;
  /** Worlds open to ride to (the others' tabs are dark). */
  open(world: WorldId): boolean;
  /** Worlds in the game now (a world the parent switched off has no page). */
  shown?(world: WorldId): boolean;
  /** The special train's pictogram for each page, and whether it is unlocked. */
  train(world: WorldId): { icon: string; unlocked: boolean };
}

/** A tap (pointerdown), or a press by keyboard, switch access or a game controller (a click without a pointer). */
function onTap(e: HTMLElement, fn: () => void): void {
  e.addEventListener('pointerdown', (ev) => {
    ev.stopPropagation();
    fn();
  });
  e.addEventListener('click', (ev) => {
    if (ev.detail === 0) fn();
  });
}

/** The album closes by itself after this long without a tap, so the game never stays covered. */
const IDLE_CLOSE_MS = 40_000;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent?: HTMLElement) => {
  const e = document.createElement(tag);
  e.className = cls;
  parent?.appendChild(e);
  return e;
};

export class Album {
  readonly button: HTMLButtonElement;
  private readonly overlay: HTMLDivElement;
  private readonly tabs: HTMLDivElement;
  private readonly page: HTMLDivElement;
  private readonly trainSpot: HTMLButtonElement;
  private current: WorldId;
  private idle: ReturnType<typeof setTimeout> | null = null;

  constructor(
    parent: HTMLElement,
    worlds: readonly WorldId[],
    private readonly state: () => AlbumState,
    private readonly h: AlbumHandlers,
  ) {
    this.current = worlds[0]!;
    this.button = el('button', 'ib album-btn', parent);
    this.button.type = 'button';
    this.button.setAttribute('aria-label', 'Album nálepiek');
    this.button.innerHTML = ICON.album;
    onTap(this.button, () => this.open());

    this.overlay = el('div', 'album', parent);
    this.overlay.hidden = true;
    this.overlay.setAttribute('role', 'dialog');
    this.overlay.setAttribute('aria-label', 'Album nálepiek');
    this.overlay.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (e.target === this.overlay) this.close();
      else this.touch();
    });
    const book = el('div', 'album-book', this.overlay);
    const close = el('button', 'ib album-close', book);
    close.type = 'button';
    close.setAttribute('aria-label', 'Zavrieť album');
    close.innerHTML = ICON.close;
    onTap(close, () => this.close());
    this.tabs = el('div', 'album-tabs', book);
    this.tabs.setAttribute('role', 'tablist');
    for (const w of worlds) {
      const t = el('button', 'album-tab', this.tabs);
      t.type = 'button';
      t.dataset.world = w;
      t.setAttribute('role', 'tab');
      t.innerHTML = WORLD_ICON[w];
      onTap(t, () => {
        this.touch();
        this.show(w);
      });
    }
    this.page = el('div', 'album-page', book);
    this.trainSpot = el('button', 'album-train', book);
    this.trainSpot.type = 'button';
    onTap(this.trainSpot, () => {
      this.touch();
      this.trainSpot.classList.remove('nudge');
      void this.trainSpot.offsetWidth;
      this.trainSpot.classList.add('nudge');
      this.h.train(this.current);
    });
  }

  get isOpen(): boolean {
    return !this.overlay.hidden;
  }

  /** Open the album at a world's page (the current world's by default). */
  open(world?: WorldId): void {
    if (world) this.current = world;
    this.overlay.hidden = false;
    this.render();
    this.touch();
    this.h.opened();
  }

  close(): void {
    if (this.overlay.hidden) return;
    this.overlay.hidden = true;
    if (this.idle) clearTimeout(this.idle);
    this.idle = null;
    this.h.closed();
  }

  /** Turn to a world's page. */
  show(world: WorldId): void {
    this.current = world;
    this.render();
  }

  /** The page open now (or last). */
  get shownPage(): WorldId {
    return this.current;
  }

  setVisible(v: boolean): void {
    this.button.hidden = !v;
    if (!v) this.close();
  }

  /** A sticker has just landed on the album button: it bounces. */
  bump(): void {
    this.button.classList.remove('bump');
    void this.button.offsetWidth;
    this.button.classList.add('bump');
  }

  /** Redraw the open page (after a new sticker). */
  refresh(): void {
    if (this.isOpen) this.render();
  }

  /** Something happened in the album: it stays open a while longer. */
  keepOpen(): void {
    this.touch();
  }

  private touch(): void {
    if (this.idle) clearTimeout(this.idle);
    this.idle = setTimeout(() => this.close(), IDLE_CLOSE_MS);
  }

  private render(): void {
    const st = this.state();
    for (const t of this.tabs.querySelectorAll<HTMLButtonElement>('.album-tab')) {
      const w = t.dataset.world as WorldId;
      const sel = w === this.current;
      t.setAttribute('aria-selected', String(sel));
      t.classList.toggle(
        'full',
        STICKERS[w].every((s) => st.have.has(s)),
      );
      t.classList.toggle('locked', !st.open(w));
      t.hidden = !(st.shown?.(w) ?? true);
    }
    this.page.innerHTML = '';
    this.page.dataset.world = this.current;
    for (const id of STICKERS[this.current]) {
      const has = st.have.has(id);
      const slot = el('button', `album-slot ${has ? 'has' : 'empty'}`, this.page);
      slot.type = 'button';
      slot.dataset.sticker = id;
      slot.setAttribute('aria-label', has ? `Nálepka ${id}` : 'Prázdne miesto');
      slot.innerHTML = STICKER_ART[id];
      onTap(slot, () => {
        this.touch();
        slot.classList.remove('tapped');
        void slot.offsetWidth;
        slot.classList.add('tapped');
        if (has) this.h.sticker(id);
      });
    }
    const train = st.train(this.current);
    this.trainSpot.innerHTML = `<span class="rails"></span>${train.icon}`;
    this.trainSpot.classList.toggle('locked', !train.unlocked);
    this.trainSpot.setAttribute('aria-label', train.unlocked ? 'Odomknutá súprava' : 'Zamknutá súprava');
  }
}
