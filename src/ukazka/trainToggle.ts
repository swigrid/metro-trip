/*
 * The design preview's switch inside the real game (`?vlak=novy` or `?vlak=dnes`,
 * `&suprava=<train>`): a small pill at the top that picks a train and swaps
 * today's model for the new one while it rides, and shows how the device copes.
 * Only for Roman's preview; the child's game never shows it.
 */
import { NEW_TRAIN } from '../render/metroDetail';
import { PREVIEW_SETS } from './sets';

export interface TrainToggleHandlers {
  /** Today's or the new model: build the train again. */
  refresh(): void;
  /** Ride this train. */
  pick(id: string): void;
  /** The train ridden now. */
  current(): string;
}

export function showTrainToggle(parent: HTMLElement, h: TrainToggleHandlers): void {
  const box = document.createElement('div');
  box.className = 'ukazka-toggle';
  box.innerHTML =
    `<select aria-label="Súprava">${PREVIEW_SETS.map((p) => `<option value="${p.id}">${p.name}</option>`).join('')}</select>` +
    '<button type="button" data-v="dnes">Dnešná</button><button type="button" data-v="novy">Nová</button>' +
    '<span class="ukazka-stats"></span><a href="./ukazka-vlak.html">Ukážka</a>';
  const style = document.createElement('style');
  style.textContent = `
    .ukazka-toggle { position: fixed; top: calc(env(safe-area-inset-top) + 96px); left: 50%; transform: translateX(-50%);
      z-index: 50; display: flex; gap: 4px; padding: 4px; border-radius: 999px; background: rgba(15, 24, 52, 0.78);
      font: 600 15px/1 -apple-system, system-ui, sans-serif; align-items: center; }
    .ukazka-toggle button, .ukazka-toggle a { border: 0; border-radius: 999px; padding: 9px 14px; color: #fff;
      background: transparent; font: inherit; text-decoration: none; }
    .ukazka-toggle select { border: 0; border-radius: 999px; padding: 8px 10px; font: inherit; color: #fff;
      background: rgba(255,255,255,0.16); }
    .ukazka-toggle button.on { background: #1f9d55; }
    .ukazka-toggle a { opacity: 0.8; }
    .ukazka-stats { padding: 0 6px; font-weight: 500; font-size: 13px; color: #cfe3ff; white-space: nowrap; }`;
  document.head.append(style);
  const select = box.querySelector('select')!;
  const url = (k: string, v: string) => {
    const u = new URL(location.href);
    u.searchParams.set(k, v);
    history.replaceState(null, '', u);
  };
  const paint = () => {
    box
      .querySelectorAll('button')
      .forEach((b) => b.classList.toggle('on', (b.dataset.v === 'novy') === NEW_TRAIN.on));
    select.value = h.current();
  };
  for (const ev of ['pointerdown', 'touchstart', 'keydown'])
    box.addEventListener(ev, (e) => e.stopPropagation());
  box.addEventListener('click', (e) => {
    e.stopPropagation();
    const v = (e.target as HTMLElement).dataset.v;
    if (!v) return;
    const on = v === 'novy';
    if (on === NEW_TRAIN.on) return;
    NEW_TRAIN.on = on;
    url('vlak', v);
    paint();
    h.refresh();
  });
  select.addEventListener('change', () => {
    h.pick(select.value);
    url('suprava', select.value);
    paint();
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
    if (select.value !== h.current() && document.activeElement !== select) select.value = h.current();
  }, 1000);
}
