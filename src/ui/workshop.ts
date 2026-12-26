/*
 * The workshop in the depot, without a single letter. Two pages:
 *  - the train: a big picture of the chosen train; the big colour dots paint
 *    its body, the small ones its stripe; a tap on a sticker from the album
 *    sticks it on, a tap on a sticker on the train peels it off again;
 *  - the station: a picture of the child's own station; three roofs to pick,
 *    colours for it, and things to put on the platform (a tap on one there
 *    takes it away again).
 * Every choice shows at once; the colours and things say their English word.
 */
import type { StickerId } from '../core/album';
import {
  PAINT,
  PAINT_COLORS,
  ROOF_SHAPES,
  STATION_ITEMS,
  STATION_SLOTS,
  TRAIN_STICKERS,
  type MyStation,
  type PaintColor,
  type PaintZone,
  type RoofShape,
  type StationItem,
  type TrainPaint,
} from '../core/workshop';
import { paintedSet, type TrainSet } from '../render/trainSets';
import { ICON } from './icons';
import { STICKER_ART } from './stickers';
import { trainSidePicture, type Spot } from './trainArt';

export interface WorkshopState {
  /** The train's own colours (before any paint) and whether it is a steam train. */
  base: { body: number; stripe: number; steam: boolean };
  /** The train itself: with the detailed trains, its picture is the whole train as the model is. */
  set?: TrainSet;
  detailed?: boolean;
  paint: TrainPaint | undefined;
  have: readonly StickerId[];
  station: MyStation;
}

export interface WorkshopHandlers {
  state(): WorkshopState;
  paint(zone: PaintZone, color: PaintColor): void;
  stick(id: StickerId): void;
  peel(i: number): void;
  clearTrain(): void;
  station(st: MyStation): void;
  clearStation(): void;
  /** Say the English word of a colour or a thing picked. */
  word(group: 'colour' | 'item' | 'sticker', id: string): void;
  opened(): void;
  closed(): void;
}

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
const inner = (art: string) => art.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
const svg = (body: string, view = '0 0 48 48') => `<svg viewBox="${view}" aria-hidden="true">${body}</svg>`;

/** Things for the platform, as pictures. */
export const ITEM_ART: Record<StationItem, string> = {
  bench: svg(
    '<rect x="6" y="22" width="36" height="5" rx="1.5" fill="#8a5a36"/><rect x="6" y="12" width="36" height="5" rx="1.5" fill="#8a5a36"/><path d="M10 27 V38 M38 27 V38 M10 17 V22 M38 17 V22" stroke="#3a3f46" stroke-width="3"/>',
  ),
  flowers: svg(
    '<rect x="10" y="30" width="28" height="12" rx="2" fill="#8a5a36"/><path d="M16 30 V20 M24 30 V16 M32 30 V20" stroke="#2f7a35" stroke-width="2.5"/><circle cx="16" cy="18" r="5" fill="#ff5aa8"/><circle cx="24" cy="13" r="5" fill="#ffd23f"/><circle cx="32" cy="18" r="5" fill="#e53935"/>',
  ),
  lamp: svg(
    '<path d="M24 44 V14" stroke="#2b2f36" stroke-width="3.5"/><path d="M15 14 L33 14 L29 6 L19 6Z" fill="#2b2f36"/><circle cx="24" cy="17" r="5" fill="#ffe08a"/><path d="M16 44 H32" stroke="#2b2f36" stroke-width="3.5" stroke-linecap="round"/>',
  ),
  tree: svg(
    '<path d="M18 34 H30 L28 44 H20Z" fill="#c0703f"/><path d="M24 34 V24" stroke="#7a5236" stroke-width="3"/><circle cx="24" cy="16" r="11" fill="#3fae4a"/><circle cx="20" cy="13" r="3" fill="#7fd36a"/>',
  ),
  cat: svg(
    '<ellipse cx="22" cy="34" rx="12" ry="8" fill="#f39c12"/><circle cx="33" cy="22" r="8" fill="#f39c12"/><path d="M27 17 L28 8 L33 14Z M39 17 L38 8 L33 14Z" fill="#f39c12"/><circle cx="30" cy="22" r="1.4" fill="#151a22"/><circle cx="36" cy="22" r="1.4" fill="#151a22"/><path d="M10 34 Q2 28 8 20" stroke="#f39c12" stroke-width="3.5" fill="none" stroke-linecap="round"/>',
  ),
  dog: svg(
    '<ellipse cx="20" cy="33" rx="12" ry="9" fill="#8d6e63"/><circle cx="32" cy="20" r="9" fill="#8d6e63"/><ellipse cx="37" cy="23" rx="5" ry="4" fill="#f5f5f5"/><circle cx="41" cy="22" r="1.8" fill="#151a22"/><circle cx="31" cy="17" r="1.4" fill="#151a22"/><path d="M26 14 Q22 18 24 26" stroke="#5d4037" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M8 30 Q3 24 6 18" stroke="#8d6e63" stroke-width="3.5" fill="none" stroke-linecap="round"/>',
  ),
};

/** The three roofs, as pictures. */
const ROOF_ART: Record<RoofShape, string> = {
  flat: svg(
    '<rect x="4" y="14" width="40" height="7" rx="2" fill="#6b7480"/><path d="M10 21 V40 M38 21 V40" stroke="#3a3f46" stroke-width="3"/><rect x="4" y="40" width="40" height="4" fill="#9aa3ad"/>',
  ),
  arch: svg(
    '<path d="M4 24 Q24 2 44 24 L40 24 Q24 8 8 24Z" fill="#6b7480"/><path d="M10 24 V40 M38 24 V40" stroke="#3a3f46" stroke-width="3"/><rect x="4" y="40" width="40" height="4" fill="#9aa3ad"/>',
  ),
  peak: svg(
    '<path d="M2 24 L24 6 L46 24 L40 24 L24 12 L8 24Z" fill="#6b7480"/><path d="M10 24 V40 M38 24 V40" stroke="#3a3f46" stroke-width="3"/><rect x="4" y="40" width="40" height="4" fill="#9aa3ad"/>',
  ),
};

/** The workshop's pictograms: a brush (the train page), a station (the station page), an eraser. */
export const WORKSHOP_ICON = {
  workshop: svg(
    '<path d="M30 6 L42 18 L24 36 L12 24Z" fill="#ffd23f" stroke="#151a22" stroke-width="2" stroke-linejoin="round"/><path d="M12 24 L24 36 L18 42 Q10 46 6 42 Q2 38 6 30Z" fill="#e53935" stroke="#151a22" stroke-width="2" stroke-linejoin="round"/><path d="M30 6 L36 0 L48 12 L42 18" fill="#8a5a36" stroke="#151a22" stroke-width="2" stroke-linejoin="round"/>',
  ),
  train: svg(
    '<rect x="4" y="14" width="40" height="22" rx="6" fill="#43a047" stroke="#151a22" stroke-width="2"/><rect x="9" y="18" width="8" height="7" rx="1" fill="#1d2633"/><rect x="20" y="18" width="8" height="7" rx="1" fill="#1d2633"/><rect x="31" y="18" width="8" height="7" rx="1" fill="#1d2633"/><rect x="4" y="28" width="40" height="3" fill="#fdd835"/><circle cx="13" cy="39" r="3.5" fill="#151a22"/><circle cx="35" cy="39" r="3.5" fill="#151a22"/><path d="M36 4 L44 12" stroke="#e53935" stroke-width="4" stroke-linecap="round"/>',
  ),
  station: svg(
    '<path d="M2 20 L24 6 L46 20Z" fill="#e53935" stroke="#151a22" stroke-width="2" stroke-linejoin="round"/><path d="M10 20 V38 M38 20 V38" stroke="#3a3f46" stroke-width="3"/><rect x="4" y="38" width="40" height="5" fill="#9aa3ad"/><rect x="15" y="30" width="18" height="3" fill="#8a5a36"/><circle cx="24" cy="26" r="3" fill="#ffd23f"/>',
  ),
  /** Back to how it was: a circular arrow. */
  erase: svg(
    '<path d="M36 14 A15 15 0 1 0 39 30" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M30 6 L40 14 L30 20Z" fill="#fff"/>',
  ),
};

/** A side view of a train in its colours, with its stickers. */
function trainPicture(body: string, stripe: string, steam: boolean, stickers: readonly StickerId[]): string {
  let s = '';
  if (steam) {
    s += `<rect x="16" y="40" width="120" height="50" rx="20" fill="${body}" stroke="#151a22" stroke-width="3"/>`;
    s += `<rect x="120" y="20" width="44" height="70" rx="6" fill="${body}" stroke="#151a22" stroke-width="3"/>`;
    s += `<rect x="128" y="28" width="28" height="22" rx="3" fill="#1d2633"/>`;
    s += `<rect x="36" y="16" width="16" height="26" fill="#2b2f36"/>`;
    s += `<rect x="16" y="70" width="120" height="8" fill="${stripe}"/>`;
    s += `<rect x="176" y="30" width="134" height="60" rx="6" fill="${body}" stroke="#151a22" stroke-width="3"/>`;
    s += `<rect x="176" y="66" width="134" height="24" rx="4" fill="${stripe}" stroke="#151a22" stroke-width="3"/>`;
    for (const x of [186, 220, 254, 288])
      s += `<rect x="${x}" y="38" width="16" height="16" rx="2" fill="#1d2633"/>`;
    for (const x of [40, 80, 120])
      s += `<circle cx="${x}" cy="98" r="14" fill="#151a22"/><circle cx="${x}" cy="98" r="5" fill="${stripe}"/>`;
    for (const x of [200, 286]) s += `<circle cx="${x}" cy="100" r="10" fill="#151a22"/>`;
  } else {
    s += `<rect x="10" y="22" width="300" height="74" rx="18" fill="${body}" stroke="#151a22" stroke-width="3"/>`;
    for (const x of [26, 96, 166, 236])
      s += `<rect x="${x}" y="32" width="54" height="22" rx="4" fill="#1d2633"/>`;
    s += `<rect x="10" y="60" width="300" height="9" fill="${stripe}"/>`;
    for (const x of [84, 154, 224])
      s += `<rect x="${x}" y="30" width="12" height="62" rx="2" fill="${stripe}" stroke="#151a22" stroke-width="2"/>`;
    s += `<path d="M150 22 V8 M136 8 H164" stroke="#151a22" stroke-width="4" stroke-linecap="round"/>`;
    for (const x of [50, 110, 210, 270]) s += `<circle cx="${x}" cy="100" r="10" fill="#151a22"/>`;
  }
  // The stickers on its side.
  stickers.forEach((id, i) => {
    const x = (steam ? 180 : 30) + i * (steam ? 32 : 70);
    const w = steam ? 28 : 44;
    s += `<rect x="${x - 2}" y="${steam ? 56 : 66}" width="${w + 4}" height="${w + 4}" rx="6" fill="#fff"/>`;
    s += `<svg x="${x}" y="${steam ? 58 : 68}" width="${w}" height="${w}" viewBox="0 0 48 48">${inner(STICKER_ART[id])}</svg>`;
  });
  return svg(s, '0 0 320 120');
}

/** Where the stickers sit on the picture (fractions of its width and height), for their buttons. */
const stickerSpot = (i: number, steam: boolean) =>
  steam
    ? { x: (180 + i * 32) / 320, y: 56 / 120, w: 32 / 320, h: 32 / 120 }
    : { x: (28 + i * 70) / 320, y: 64 / 120, w: 48 / 320, h: 48 / 120 };

/** A side view of the child's station. */
function stationPicture(st: MyStation): string {
  const c = hex(PAINT[st.color]);
  let s =
    '<rect x="0" y="120" width="320" height="16" fill="#9aa3ad"/><rect x="0" y="136" width="320" height="8" fill="#6b4a2a"/>';
  for (const x of [40, 160, 280]) s += `<rect x="${x - 4}" y="56" width="8" height="64" fill="#3a3f46"/>`;
  if (st.roof === 'flat')
    s += `<rect x="10" y="44" width="300" height="14" rx="4" fill="${c}" stroke="#151a22" stroke-width="3"/>`;
  else if (st.roof === 'arch')
    s += `<path d="M10 60 Q160 -10 310 60 L296 60 Q160 6 24 60Z" fill="${c}" stroke="#151a22" stroke-width="3"/>`;
  else
    s += `<path d="M4 62 L160 8 L316 62 L298 62 L160 22 L22 62Z" fill="${c}" stroke="#151a22" stroke-width="3"/>`;
  st.items.forEach((item, i) => {
    s += `<svg x="${12 + i * 50}" y="78" width="44" height="44" viewBox="0 0 48 48">${inner(ITEM_ART[item])}</svg>`;
  });
  return svg(s, '0 0 320 150');
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent?: HTMLElement) => {
  const e = document.createElement(tag);
  e.className = cls;
  parent?.appendChild(e);
  return e;
};

/** A button that works by a tap and by a click without a pointer (keyboard, a controller's focus). */
function button(
  parent: HTMLElement,
  cls: string,
  label: string,
  html: string,
  fn: () => void,
): HTMLButtonElement {
  const b = el('button', cls, parent);
  b.type = 'button';
  b.setAttribute('aria-label', label);
  b.innerHTML = html;
  b.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    b.classList.remove('tapped');
    void b.offsetWidth;
    b.classList.add('tapped');
    fn();
  });
  b.addEventListener('click', (e) => {
    if (e.detail === 0) fn();
  });
  return b;
}

export class Workshop {
  private readonly overlay: HTMLDivElement;
  private readonly card: HTMLDivElement;
  private page: 'train' | 'station' = 'train';

  constructor(
    parent: HTMLElement,
    private readonly h: WorkshopHandlers,
  ) {
    this.overlay = el('div', 'workshop', parent);
    this.overlay.hidden = true;
    this.overlay.setAttribute('role', 'dialog');
    this.overlay.setAttribute('aria-label', 'Dielňa');
    this.overlay.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.card = el('div', 'workshop-card', this.overlay);
  }

  get isOpen(): boolean {
    return !this.overlay.hidden;
  }

  /** Every button of the workshop, for a controller's focus. */
  get buttons(): HTMLElement[] {
    return this.isOpen ? [...this.card.querySelectorAll<HTMLElement>('button')] : [];
  }

  get shownPage(): 'train' | 'station' {
    return this.page;
  }

  open(page: 'train' | 'station' = 'train'): void {
    this.page = page;
    this.overlay.hidden = false;
    this.render();
    this.h.opened();
  }

  close(): void {
    if (this.overlay.hidden) return;
    this.overlay.hidden = true;
    this.h.closed();
  }

  private render(): void {
    const st = this.h.state();
    this.card.innerHTML = '';
    const top = el('div', 'ws-top', this.card);
    for (const p of ['train', 'station'] as const) {
      const b = button(
        top,
        `ws-tab${p === this.page ? ' on' : ''}`,
        p === 'train' ? 'Vlak' : 'Stanica',
        WORKSHOP_ICON[p],
        () => {
          this.page = p;
          this.render();
        },
      );
      b.dataset.page = p;
    }
    button(top, 'ib ws-close', 'Zavrieť dielňu', ICON.close, () => this.close());
    if (this.page === 'train') this.renderTrain(st);
    else this.renderStation(st);
  }

  private renderTrain(st: WorkshopState): void {
    const p = st.paint;
    const body = p?.body ? hex(PAINT[p.body]) : hex(st.base.body);
    const stripe = p?.stripe ? hex(PAINT[p.stripe]) : hex(st.base.stripe);
    const pic = el('div', 'ws-picture', this.card);
    let spots: Spot[] | null = null;
    if (st.detailed && st.set) {
      // The whole train in its paint, its stickers where the model has them.
      const painted = paintedSet(st.set, p?.body ? PAINT[p.body] : null, p?.stripe ? PAINT[p.stripe] : null);
      const art = trainSidePicture(painted, p?.stickers ?? []);
      pic.innerHTML = art.svg;
      spots = art.spots;
    } else pic.innerHTML = trainPicture(body, stripe, st.base.steam, p?.stickers ?? []);
    // A tap on a sticker on the train peels it off.
    (p?.stickers ?? []).forEach((id, i) => {
      const spot = spots?.[i] ?? stickerSpot(i, st.base.steam);
      const b = button(pic, 'ws-on', 'Odlepiť nálepku', '', () => {
        this.h.peel(i);
        this.render();
      });
      b.dataset.sticker = id;
      Object.assign(b.style, {
        left: `${spot.x * 100}%`,
        top: `${spot.y * 100}%`,
        width: `${spot.w * 100}%`,
        height: `${spot.h * 100}%`,
      });
    });
    const row = el('div', 'ws-row', this.card);
    const erase = button(row, 'ib ws-erase', 'Pôvodné farby', WORKSHOP_ICON.erase, () => {
      this.h.clearTrain();
      this.render();
    });
    erase.dataset.act = 'erase';
    for (const zone of ['body', 'stripe'] as const) {
      const colours = el('div', `ws-colours ${zone}`, this.card);
      for (const c of PAINT_COLORS) {
        const b = button(colours, 'ws-colour', `Farba ${c}`, '', () => {
          this.h.paint(zone, c);
          this.h.word('colour', c);
          this.render();
        });
        b.dataset.zone = zone;
        b.dataset.colour = c;
        b.style.background = hex(PAINT[c]);
        if ((zone === 'body' ? p?.body : p?.stripe) === c) b.classList.add('on');
      }
    }
    const stickers = el('div', 'ws-stickers', this.card);
    if (!st.have.length) stickers.classList.add('empty');
    for (const id of st.have) {
      const b = button(stickers, 'ws-sticker', `Nálepka ${id}`, STICKER_ART[id], () => {
        this.h.stick(id);
        this.h.word('sticker', id);
        this.render();
      });
      b.dataset.sticker = id;
    }
    this.card.dataset.full = String((p?.stickers.length ?? 0) >= TRAIN_STICKERS);
  }

  private renderStation(st: WorkshopState): void {
    const s = st.station;
    const pic = el('div', 'ws-picture station', this.card);
    pic.innerHTML = stationPicture(s);
    s.items.forEach((item, i) => {
      const b = button(pic, 'ws-on', 'Odobrať', '', () => {
        this.h.station({ ...s, items: s.items.filter((_, k) => k !== i) });
        this.render();
      });
      b.dataset.item = item;
      Object.assign(b.style, {
        left: `${((12 + i * 50) / 320) * 100}%`,
        top: `${(78 / 150) * 100}%`,
        width: `${(44 / 320) * 100}%`,
        height: `${(44 / 150) * 100}%`,
      });
    });
    const roofs = el('div', 'ws-row', this.card);
    const erase = button(roofs, 'ib ws-erase', 'Pôvodná stanica', WORKSHOP_ICON.erase, () => {
      this.h.clearStation();
      this.render();
    });
    erase.dataset.act = 'erase';
    for (const r of ROOF_SHAPES) {
      const b = button(roofs, `ws-roof${s.roof === r ? ' on' : ''}`, `Strecha ${r}`, ROOF_ART[r], () => {
        this.h.station({ ...s, roof: r });
        this.render();
      });
      b.dataset.roof = r;
    }
    const colours = el('div', 'ws-colours roof', this.card);
    for (const c of PAINT_COLORS) {
      const b = button(colours, `ws-colour${s.color === c ? ' on' : ''}`, `Farba ${c}`, '', () => {
        this.h.station({ ...s, color: c });
        this.h.word('colour', c);
        this.render();
      });
      b.dataset.zone = 'roof';
      b.dataset.colour = c;
      b.style.background = hex(PAINT[c]);
    }
    const items = el('div', 'ws-items', this.card);
    for (const item of STATION_ITEMS) {
      const b = button(items, 'ws-item', `Pridať ${item}`, ITEM_ART[item], () => {
        const list = [...s.items, item];
        while (list.length > STATION_SLOTS) list.shift();
        this.h.station({ ...s, items: list });
        this.h.word('item', item);
        this.render();
      });
      b.dataset.item = item;
    }
  }
}
