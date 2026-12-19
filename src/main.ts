import './ui/styles.css';
import { registerSW } from 'virtual:pwa-register';
import { Game } from './game/game';
import { isWorldId } from './core/types';
import { PREVIEW, REAL_BUILD } from './core/edition';
import { chooseWorld } from './ui/worldChooser';
import { loadRealAssets } from './render/real';
import { showPreviewBadge } from './ui/previewBadge';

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

function startGame(world: string | null, mode: string | null): void {
  const seed = params.get('seed');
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
  if (PREVIEW || REAL_BUILD) showPreviewBadge(app);
  // Checks on a device or simulator (`?fps`): frames per second and resolution in a corner.
  if (params.has('fps')) {
    const el = document.createElement('div');
    el.style.cssText =
      'position:fixed;left:50%;bottom:4px;transform:translateX(-50%);z-index:99;font:600 13px system-ui;color:#fff;background:#0009;padding:2px 8px;border-radius:6px;pointer-events:none';
    document.body.appendChild(el);
    const dbg = () =>
      (window as unknown as { __metro?: { state: { fps: number; pixelRatio: number } } }).__metro;
    setInterval(() => {
      const st = dbg()?.state;
      if (st)
        el.textContent = `${Math.round(st.fps)} fps · ${st.pixelRatio.toFixed(2)}x · ${innerWidth}x${innerHeight}`;
    }, 1000);
  }
}

if (!hasWebGL()) fallback();
else if (REAL_BUILD && !params.has('world')) {
  // The landscape preview: two big pictures first (its textures load meanwhile), then the ride
  // right in that world.
  void loadRealAssets();
  void chooseWorld(app).then((w) => startGame(w, params.get('mode') ?? 'trip'));
} else startGame(params.get('world'), params.get('mode'));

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
