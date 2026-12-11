/*
 * What the travellers and the album show over the 3D view, all without a
 * single letter: the bubble with a destination over a traveller waiting on a
 * platform, the badges of travellers riding along (top of the screen), the
 * sticker that flies from a traveller to the album, and the celebration when
 * stickers unlock a train.
 */
import type { FriendKind } from '../core/lure';
import type { TravellerLook } from '../core/passengers';
import type { WorldId } from '../core/types';
import { ICON, personIcon, WORLD_ICON } from './icons';
import { REINDEER_ART, STICKER_ART } from './stickers';
import { ITEM_ART } from './workshop';

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

/** A friend from the favourite world in a rider's badge: its sticker (or the workshop's picture). */
const FRIEND_ART: Record<FriendKind, string> = {
  sheep: STICKER_ART.sheep,
  snowman: STICKER_ART.snowman,
  crab: STICKER_ART.crab,
  dog: ITEM_ART.dog,
  camel: STICKER_ART.camel,
  monkey: STICKER_ART.monkey,
  cat: ITEM_ART.cat,
  duck: STICKER_ART.duck,
  reindeer: REINDEER_ART,
};

export const travellerIcon = (l: TravellerLook): string =>
  l.friend
    ? FRIEND_ART[l.friend]
    : personIcon({
        shirt: hex(l.shirt),
        trousers: hex(l.trousers),
        hat: hex(l.hat),
        bag: hex(l.bag),
        skin: hex(l.skin),
        hair: hex(l.hair),
      });

export interface RiderView {
  id: number;
  dest: WorldId;
  look: TravellerLook;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent?: HTMLElement) => {
  const e = document.createElement(tag);
  e.className = cls;
  parent?.appendChild(e);
  return e;
};

const restart = (e: HTMLElement, cls: string) => {
  e.classList.remove(cls);
  void e.offsetWidth;
  e.classList.add(cls);
};

/** Centre of an element on screen. */
const centre = (e: Element): { x: number; y: number } => {
  const r = e.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

/** Move an element by a translation (remembered, so a flight can start from there) and a scale. */
const place = (e: HTMLElement, x: number, y: number, scale = 1) => {
  e.dataset.x = String(x);
  e.dataset.y = String(y);
  e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${scale})`;
};

/** Seconds a sticker or bubble takes to fly to its place. */
export const FLY_S = 1.1;

export class RewardsUi {
  /** Travellers riding along: one badge each, with their destination in a bubble. */
  readonly riders: HTMLDivElement;
  private readonly badges = new Map<number, HTMLButtonElement>();
  /** The bubble over the traveller waiting on the platform. */
  private readonly bubble: HTMLDivElement;
  /** The seek-and-find: a thought cloud at the top with what is coming along the line. */
  private readonly seek: HTMLDivElement;
  private readonly layer: HTMLDivElement;
  /** On the thing to find, while it is in sight: a pulsing ring, and after a while a tapping finger. */
  private readonly mark: HTMLDivElement;
  /** A tap on the cloud: an arrow from it shows which way to look. */
  private readonly arrow: HTMLDivElement;

  constructor(
    parent: HTMLElement,
    /** The child tapped a rider's badge: say where they want to go. */
    private readonly onBadge: (dest: WorldId) => void,
    /** The child tapped the seek-and-find's cloud (it is only a hint): say what to find, show where. */
    private readonly onSeek: () => void = () => undefined,
  ) {
    this.riders = el('div', 'riders', parent);
    this.riders.setAttribute('role', 'group');
    this.riders.setAttribute('aria-label', 'Cestujúci');
    this.layer = el('div', 'fly-layer', parent);
    this.bubble = el('div', 'bubble', this.layer);
    this.bubble.hidden = true;
    this.seek = el('div', 'seek', parent);
    this.seek.hidden = true;
    this.seek.setAttribute('role', 'button');
    this.seek.setAttribute('aria-label', 'Hľadaj');
    this.seek.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      restart(this.seek, 'asked');
      this.onSeek();
    });
    this.mark = el('div', 'seek-mark', parent);
    this.mark.hidden = true;
    this.mark.innerHTML = `<span class="hand">${ICON.hand}</span>`;
    this.arrow = el('div', 'seek-arrow', parent);
    this.arrow.hidden = true;
    this.arrow.innerHTML = ICON.arrowStraight;
  }

  /**
   * Something is coming along the line: its picture in a thought cloud at the
   * top, with a magnifying glass, so it reads "look for this" (not a button).
   */
  showSeek(art: string): void {
    this.seek.innerHTML =
      `<span class="dots"><i></i><i></i></span><span class="cloud">${art}</span>` +
      `<span class="find">${ICON.magnifier}</span>`;
    this.seek.className = 'seek';
    this.seek.hidden = false;
    restart(this.seek, 'appear');
  }

  /** It is in sight now: the cloud wiggles, so the child looks for it. */
  seekInSight(on: boolean): void {
    this.seek.classList.toggle('look', on);
  }

  /**
   * The ring on the thing to find (screen point, CSS pixels): shown while it
   * is in sight and not found; `hand` adds a finger tapping it.
   */
  markSeek(x: number, y: number, shown: boolean, hand: boolean): void {
    this.mark.hidden = !shown;
    if (!shown) return;
    this.mark.classList.toggle('hint', hand);
    this.mark.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }

  get seekMarked(): boolean {
    return !this.mark.hidden;
  }

  get seekHand(): boolean {
    return !this.mark.hidden && this.mark.classList.contains('hint');
  }

  /**
   * Show which way to look: an arrow glides from the cloud towards the point
   * (x, y) on screen (or towards the edge of the screen, the way it will come).
   */
  pointSeek(x: number, y: number): void {
    const c = centre(this.seek);
    const dx = x - c.x;
    const dy = y - c.y;
    const len = Math.hypot(dx, dy) || 1;
    const angle = Math.atan2(dy, dx) + Math.PI / 2;
    this.arrow.style.left = `${c.x}px`;
    this.arrow.style.top = `${c.y}px`;
    this.arrow.style.setProperty('--a', `${angle}rad`);
    this.arrow.style.setProperty('--d', `${Math.max(60, len - 50).toFixed(0)}px`);
    this.arrow.hidden = false;
    restart(this.arrow, 'go');
    clearTimeout(this.arrowTimer);
    this.arrowTimer = setTimeout(() => (this.arrow.hidden = true), 2600);
  }

  private arrowTimer: ReturnType<typeof setTimeout> | undefined;

  get seekPointing(): boolean {
    return !this.arrow.hidden;
  }

  /** Found (it pops) or gone by (it fades away). */
  hideSeek(found: boolean): void {
    this.mark.hidden = true;
    this.arrow.hidden = true;
    if (this.seek.hidden) return;
    this.seek.classList.add(found ? 'found' : 'gone');
    setTimeout(
      () => {
        this.seek.hidden = true;
        this.seek.className = 'seek';
      },
      found ? 600 : 1200,
    );
  }

  get seekShown(): boolean {
    return (
      !this.seek.hidden && !this.seek.classList.contains('gone') && !this.seek.classList.contains('found')
    );
  }

  /** Show the riders' badges (added ones pop in, gone ones are removed). */
  setRiders(list: readonly RiderView[]): void {
    const keep = new Set(list.map((r) => r.id));
    for (const [id, b] of this.badges)
      if (!keep.has(id)) {
        b.remove();
        this.badges.delete(id);
      }
    for (const r of list) {
      if (this.badges.has(r.id)) continue;
      const b = el('button', 'ib rider', this.riders);
      b.type = 'button';
      b.dataset.rider = String(r.id);
      b.dataset.dest = r.dest;
      if (r.look.friend) b.dataset.friend = r.look.friend;
      b.setAttribute('aria-label', `Cestujúci do sveta ${r.dest}`);
      b.innerHTML = `<span class="who">${travellerIcon(r.look)}</span><span class="want">${WORLD_ICON[r.dest]}</span>`;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        restart(b, 'hop');
        this.onBadge(r.dest);
      });
      b.addEventListener('click', (e) => {
        if (e.detail === 0) this.onBadge(r.dest);
      });
      this.badges.set(r.id, b);
      restart(b, 'arrive');
    }
  }

  /** The rider's badge, e.g. for the bubble to fly to. */
  badge(id: number): HTMLElement | null {
    return this.badges.get(id) ?? null;
  }

  /** Riders hop to remind the child where they want to go (a junction comes). */
  remind(): void {
    for (const b of this.badges.values()) restart(b, 'hop');
  }

  /** The child picked a rider's world at the junction: that rider cheers. */
  cheer(dest: WorldId): void {
    for (const b of this.badges.values()) if (b.dataset.dest === dest) restart(b, 'cheer');
  }

  /** Riders whose world the train is entering glow until they get off. */
  arriving(world: WorldId | null): void {
    for (const b of this.badges.values()) b.classList.toggle('here', b.dataset.dest === world);
  }

  /**
   * A traveller on the platform wants to go to `world`: a bubble over them
   * (placed by `placeBubble`). `gap` is the art of the sticker they will
   * bring, shown as its silhouette (a gap in the album, see lure.ts).
   */
  showBubble(world: WorldId, gap: { id: string; art: string } | null = null): void {
    this.bubble.innerHTML =
      WORLD_ICON[world] + (gap ? `<span class="gap" data-sticker="${gap.id}">${gap.art}</span>` : '');
    this.bubble.classList.toggle('has-gap', !!gap);
    this.bubble.className = gap ? 'bubble has-gap' : 'bubble';
    this.bubble.hidden = false;
    restart(this.bubble, 'appear');
  }

  /** The silhouette shown in the bubble: the art's sticker, if any (for tests, by its data attribute). */
  get bubbleGap(): string | null {
    return this.bubble.querySelector<HTMLElement>('.gap')?.dataset.sticker ?? null;
  }

  get bubbleShown(): boolean {
    return !this.bubble.hidden && !this.bubble.classList.contains('flying');
  }

  /**
   * Put the bubble at a point on screen (CSS pixels; its tail points there),
   * or hide it off screen. It never covers the buttons and pictures at the
   * top (the worlds, the album, the depot, the badges, the seek cloud): when
   * the traveller stands high in the picture, the bubble floats just below them.
   */
  placeBubble(x: number, y: number, onScreen: boolean): void {
    if (this.bubble.classList.contains('flying')) return;
    this.bubble.style.visibility = onScreen ? 'visible' : 'hidden';
    place(this.bubble, x, this.belowTop(x, y));
  }

  /** The lowest of `y` and where the bubble's top clears every top element above it. */
  private belowTop(x: number, y: number): number {
    const b = this.bubble.offsetWidth || 90;
    // The bubble (and the gap at its corner) from its tail point at (x, y).
    const left = x - b / 2;
    const right = x + b * 0.82;
    const up = b * 1.42;
    let top = y - up;
    for (let pass = 0; pass < 2; pass++)
      for (const sel of ['.worlds', '.album-btn', '.train-btn', '.riders', '.seek']) {
        const e = document.querySelector<HTMLElement>(sel);
        if (!e || e.hidden || !e.childElementCount) continue;
        const r = e.getBoundingClientRect();
        if (!r.width || right < r.left || left > r.right) continue;
        // (A badge's bubble sticks out above and right of it.)
        if (top < r.bottom + 8) top = r.bottom + 8;
      }
    return top + up;
  }

  /** The traveller got on: the bubble flies up to their new badge. */
  flyBubble(to: HTMLElement | null, done: () => void): void {
    if (this.bubble.hidden) return done();
    this.flyElement(this.bubble, to, () => {
      this.hideBubble();
      done();
    });
  }

  hideBubble(): void {
    this.bubble.hidden = true;
    this.bubble.className = 'bubble';
    this.bubble.style.transition = '';
  }

  /** A sticker flies from a point on screen to `to` (the album button), then `done`. */
  flySticker(x: number, y: number, art: string, to: HTMLElement, done: () => void): void {
    const s = el('div', 'fly-sticker', this.layer);
    s.innerHTML = art;
    place(s, x, y, 0.3);
    // Grow out of the traveller's hand first, then fly.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        place(s, x, y - 40, 1.25);
        setTimeout(
          () =>
            this.flyElement(s, to, () => {
              s.remove();
              done();
            }),
          550,
        );
      }),
    );
  }

  /** Move an element from where it is now to the centre of `to`, shrinking. */
  private flyElement(e: HTMLElement, to: HTMLElement | null, done: () => void): void {
    e.classList.add('flying');
    e.style.visibility = 'visible';
    const t = to ? centre(to) : { x: window.innerWidth / 2, y: 0 };
    const now = centre(e);
    e.style.transition = `transform ${FLY_S}s cubic-bezier(.45,-0.25,.35,1)`;
    place(e, Number(e.dataset.x ?? 0) + t.x - now.x, Number(e.dataset.y ?? 0) + t.y - now.y, 0.35);
    let finished = false;
    const end = () => {
      if (finished) return;
      finished = true;
      done();
    };
    e.addEventListener('transitionend', end, { once: true });
    // In case the transition never reports its end (hidden tab).
    setTimeout(end, FLY_S * 1000 + 200);
  }

  /**
   * A full page unlocked a train: rays and confetti, the new train big in the
   * middle, then it drives off into the depot button. No text.
   */
  celebrate(trainSvg: string, depot: HTMLElement, done: () => void): void {
    const o = el('div', 'celebrate', this.layer);
    let confetti = '';
    const colours = ['#ff3b30', '#ffcc00', '#34c759', '#32ade6', '#ff5aa8', '#ff9500'];
    for (let i = 0; i < 36; i++) {
      const x = (i * 29) % 100;
      const d = ((i * 7) % 10) / 10;
      confetti += `<i style="left:${x}%;background:${colours[i % colours.length]};animation-delay:${d}s"></i>`;
    }
    o.innerHTML = `<div class="rays"></div><div class="confetti">${confetti}</div><div class="star-train">${trainSvg}</div>`;
    requestAnimationFrame(() => o.classList.add('on'));
    const train = o.querySelector<HTMLElement>('.star-train')!;
    setTimeout(() => {
      o.classList.add('leaving');
      const c = centre(train);
      const t = centre(depot);
      train.style.transition = `transform ${FLY_S}s cubic-bezier(.5,0,.4,1)`;
      train.style.transform = `translate(${(t.x - c.x).toFixed(1)}px, ${(t.y - c.y).toFixed(1)}px) scale(0.25)`;
      setTimeout(
        () => {
          o.remove();
          restart(depot, 'bump');
          done();
        },
        FLY_S * 1000 + 100,
      );
    }, 3200);
  }
}
