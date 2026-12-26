/*
 * The design preview's switch inside the real game (`?vlak=novy` or `?vlak=dnes`):
 * a small pill at the top that swaps today's metro for the new one while it rides.
 * Only for Roman's preview; the child's game never shows it.
 */
import { NEW_TRAIN } from '../render/metroDetail';

export function showTrainToggle(parent: HTMLElement, changed: () => void): void {
  const box = document.createElement('div');
  box.className = 'ukazka-toggle';
  box.innerHTML =
    '<button type="button" data-v="dnes">Dnešná</button><button type="button" data-v="novy">Nová</button>' +
    '<span class="ukazka-stats"></span><a href="./ukazka-vlak.html">Ukážka</a>';
  const style = document.createElement('style');
  style.textContent = `
    .ukazka-toggle { position: fixed; top: calc(env(safe-area-inset-top) + 10px); left: 50%; transform: translateX(-50%);
      z-index: 50; display: flex; gap: 4px; padding: 4px; border-radius: 999px; background: rgba(15, 24, 52, 0.78);
      font: 600 15px/1 -apple-system, system-ui, sans-serif; }
    .ukazka-toggle button, .ukazka-toggle a { border: 0; border-radius: 999px; padding: 9px 14px; color: #fff;
      background: transparent; font: inherit; text-decoration: none; }
    .ukazka-toggle button.on { background: #1f9d55; }
    .ukazka-toggle a { opacity: 0.8; }
    .ukazka-stats { align-self: center; padding: 0 6px; font-weight: 500; font-size: 13px; color: #cfe3ff; white-space: nowrap; }`;
  document.head.append(style);
  const paint = () =>
    box
      .querySelectorAll('button')
      .forEach((b) => b.classList.toggle('on', (b.dataset.v === 'novy') === NEW_TRAIN.on));
  box.addEventListener('pointerdown', (e) => e.stopPropagation());
  box.addEventListener('click', (e) => {
    e.stopPropagation();
    const v = (e.target as HTMLElement).dataset.v;
    if (!v) return;
    const on = v === 'novy';
    if (on === NEW_TRAIN.on) return;
    NEW_TRAIN.on = on;
    const url = new URL(location.href);
    url.searchParams.set('vlak', v);
    history.replaceState(null, '', url);
    paint();
    changed();
  });
  paint();
  parent.append(box);
  // How the device copes: frames per second, draw calls and triangles of the whole picture.
  const stats = box.querySelector<HTMLSpanElement>('.ukazka-stats')!;
  setInterval(() => {
    const st = (
      window as unknown as {
        __metro?: { state: { fps: number; drawCalls: number; triangles: number; pixelRatio: number } };
      }
    ).__metro?.state;
    if (st)
      stats.textContent = `${st.fps} fps · ${st.drawCalls} volaní · ${Math.round(st.triangles / 1000)}k △ · ×${st.pixelRatio}`;
  }, 1000);
}
