/*
 * With a controller in use, every button on screen shows the controller's
 * button that does the same, drawn as it looks on that controller (see
 * padGlyphs.ts). The drawings live in CSS variables on the HUD and are shown
 * by ::after on the buttons, so buttons that redraw themselves keep them.
 */
import type { PadKind } from '../input/gamepad';
import { padGlyph, type PadControl } from './padGlyphs';

const CONTROLS: readonly PadControl[] = [
  'south',
  'east',
  'west',
  'north',
  'menu',
  'lb',
  'rb',
  'dpadLeft',
  'dpadRight',
  'rstick',
];

const url = (svg: string) =>
  `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '))}")`;

export class PadHints {
  kind: PadKind | null = null;

  constructor(private readonly roots: readonly HTMLElement[]) {}

  /** Show the hints for a controller of this kind, or hide them (null; a keyboard draws none). */
  set(pad: PadKind | null): void {
    const kind = pad === 'keyboard' ? null : pad;
    this.kind = kind;
    for (const root of this.roots) {
      root.classList.toggle('has-pad', !!kind);
      if (kind) root.dataset.pad = kind;
      else delete root.dataset.pad;
      for (const c of CONTROLS)
        if (kind) root.style.setProperty(`--pad-${c}`, url(padGlyph(kind, c)));
        else root.style.removeProperty(`--pad-${c}`);
    }
  }

  /** The drawing of a control for the current controller (for elements made on the fly). */
  glyph(c: PadControl): string {
    return this.kind ? padGlyph(this.kind, c) : '';
  }
}
