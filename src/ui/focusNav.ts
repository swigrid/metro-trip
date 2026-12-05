/*
 * A visible focus for the controller in a menu or overlay (album, depot,
 * parent menu): a yellow ring on one button that the d-pad moves to the
 * nearest button in that direction; the bottom button presses it.
 */
import { nextInDirection, type Box } from '../input/gamepad';

export type NavDir = 'left' | 'right' | 'up' | 'down';

/** What a button is (its class and data), to find it again when the menu was drawn anew. */
const keyOf = (e: HTMLElement) =>
  `${e.className.replace(/\s*pad-focus/g, '')}|${JSON.stringify({ ...e.dataset })}|${e.getAttribute('aria-label') ?? ''}`;

export class FocusNav {
  private current: HTMLElement | null = null;
  private key = '';

  constructor(
    /** The buttons to move over now (only visible ones count). */
    private readonly items: () => HTMLElement[],
    /** Where the focus starts: the selected item, if any. */
    private readonly start?: () => HTMLElement | null,
  ) {}

  private visible(): HTMLElement[] {
    return this.items().filter((e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && !(e as HTMLButtonElement).disabled;
    });
  }

  /** The focused button (put on the first one if the focus is not on any). */
  get focused(): HTMLElement | null {
    const list = this.visible();
    if (this.current && list.includes(this.current)) return this.current;
    const same = this.key ? list.find((e) => keyOf(e) === this.key) : undefined;
    this.set(same ?? this.start?.() ?? list[0] ?? null);
    return this.current;
  }

  /** Show the ring (on the same button after the menu was drawn anew, else on the first one). */
  refresh(): void {
    if (!this.current || !this.current.isConnected) void this.focused;
  }

  private set(e: HTMLElement | null): void {
    this.current?.classList.remove('pad-focus');
    this.current = e;
    this.key = e ? keyOf(e) : '';
    if (!e) return;
    e.classList.add('pad-focus');
    e.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  move(dir: NavDir): void {
    const list = this.visible();
    const from = this.focused;
    if (!from) return;
    const boxes: Box[] = list.map((e) => e.getBoundingClientRect());
    const i = nextInDirection(boxes, list.indexOf(from), dir);
    if (i >= 0) this.set(list[i]!);
  }

  /** Press the focused button, as a tap would. */
  press(): void {
    const e = this.focused;
    if (!e) return;
    if (e instanceof HTMLInputElement && e.type === 'range') return;
    e.click();
  }

  /** The focus is shown again from the start next time. */
  clear(): void {
    this.set(null);
  }
}
