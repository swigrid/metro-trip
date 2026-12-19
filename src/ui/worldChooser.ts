/*
 * The landscape preview (REAL=1, see docs/ukazka-krajina.md) starts with two
 * big pictures without text: the mountains and the desert, the two worlds in
 * the new realistic look. A tap (or a controller: left and right, then the
 * bottom button) starts the ride right in that world, so a grown-up does not
 * have to ride there first. Nobody picks: the one with the ring starts by itself.
 */
import type { WorldId } from '../core/types';
import { WORLD_ICON } from './icons';

const AUTO_START_MS = 25_000;
export const CHOOSER_WORLDS: readonly WorldId[] = ['mountains', 'desert'];

export function chooseWorld(parent: HTMLElement, last: WorldId = 'mountains'): Promise<WorldId> {
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.className = 'mode-picker world-chooser';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Výber sveta');
    const row = document.createElement('div');
    row.className = 'mode-row';
    let focus = Math.max(0, CHOOSER_WORLDS.indexOf(last));
    let done = false;
    const buttons = CHOOSER_WORLDS.map((w, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ib mode world-pick';
      b.dataset.world = w;
      b.setAttribute('aria-label', w === 'mountains' ? 'Hory' : 'Púšť');
      b.innerHTML = WORLD_ICON[w];
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        pick(i);
      });
      b.addEventListener('click', (e) => {
        if (e.detail === 0) pick(i);
      });
      row.appendChild(b);
      return b;
    });
    const mark = () => buttons.forEach((b, i) => b.classList.toggle('last', i === focus));
    mark();
    el.appendChild(row);
    parent.appendChild(el);
    const timer = setTimeout(() => pick(focus), AUTO_START_MS);

    // A controller: left and right move the ring, the bottom button picks.
    let prev: boolean[] = [];
    const poll = () => {
      if (done) return;
      const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected);
      if (pad) {
        const now = pad.buttons.map((b) => b.pressed);
        const hit = (i: number) => now[i] && !prev[i];
        const ax = pad.axes[0] ?? 0;
        if (hit(14) || (ax < -0.6 && !prev[99])) focus = 0;
        if (hit(15) || (ax > 0.6 && !prev[99])) focus = 1;
        now[99] = Math.abs(ax) > 0.6;
        mark();
        if (hit(0)) pick(focus);
        prev = now;
      }
      requestAnimationFrame(poll);
    };
    requestAnimationFrame(poll);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') focus = 0;
      else if (e.key === 'ArrowRight') focus = 1;
      else if (e.key === 'Enter' || e.key === ' ') pick(focus);
      mark();
    };
    window.addEventListener('keydown', onKey);

    function pick(i: number): void {
      if (done) return;
      done = true;
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
      buttons[i]!.classList.add('picked');
      el.classList.add('closing');
      setTimeout(() => el.remove(), 380);
      resolve(CHOOSER_WORLDS[i]!);
    }
  });
}
