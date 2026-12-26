import './ui/styles.css';
import { registerSW } from 'virtual:pwa-register';
import { Game } from './game/game';
import { isWorldId } from './core/types';
import { PREVIEW } from './core/edition';
import { showPreviewBadge } from './ui/previewBadge';
import { NEW_TRAIN } from './render/trainLook';
import { DETAIL } from './render/detailKit';

/** The design preview of the trains (ukazka-vlak.html): in its own build and on the dev server, never in the game. */
declare const __UKAZKA__: boolean;
const UKAZKA = (typeof __UKAZKA__ !== 'undefined' && __UKAZKA__) || import.meta.env.DEV;

const app = document.getElementById('app')!;
const params = new URLSearchParams(location.search);

function fallback(): void {
  // Pictogram-free fallback is impossible here, but the parent reads this.
  app.innerHTML = '<p class="fallback">Toto zariadenie nevie zobraziť 3D grafiku (WebGL).</p>';
}

function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

if (!hasWebGL()) fallback();
else {
  const seed = params.get('seed');
  const world = params.get('world');
  const mode = params.get('mode');
  // The design preview (see ukazka-vlak.html): `?vlak=novy` rides the detailed trains, `?vlak=dnes`
  // the earlier ones; `&detail=simple` the detailed ones in their simpler look (what older devices get).
  const vlak = UKAZKA ? params.get('vlak') : null;
  if (vlak) NEW_TRAIN.on = vlak === 'novy';
  if (UKAZKA) DETAIL.force = params.get('detail') === 'simple';
  const game = new Game(app, {
    e2e: params.has('e2e'),
    // The e2e tests keep the flat land and the line their seeds were written for, unless they ask
    // for the big moments and the land's relief (`&scenic`).
    flat: params.has('e2e') && !params.has('scenic'),
    ...(seed ? { seed: Number(seed) } : {}),
    ...(isWorldId(world) ? { world } : {}),
    ...(mode === 'trip' || mode === 'driver' ? { mode } : {}),
  });
  game.start();
  if (PREVIEW) showPreviewBadge(app);
  if (UKAZKA && vlak)
    void Promise.all([import('./ukazka/trainToggle'), import('./ukazka/sets')]).then(([t, sets]) => {
      // `&suprava=<train>`: ride that one (the preview's own save may own every train).
      const suprava = params.get('suprava');
      if (suprava && sets.PREVIEW_SETS.some((p) => p.id === suprava)) game.previewTrain(suprava);
      t.showTrainToggle(app, {
        refresh: () => game.refreshTrain(),
        pick: (id) => game.previewTrain(id),
        current: () => game.trainId,
      });
    });
}

// A new version installs itself and the page reloads (autoUpdate). An app on the
// home screen can stay open in the background for days, so look for an update
// whenever it comes back to the front, not only when it starts.
if ('serviceWorker' in navigator && !params.has('nosw'))
  registerSW({
    immediate: true,
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => undefined);
      });
    },
  });
