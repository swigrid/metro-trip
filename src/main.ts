import './ui/styles.css';
import { registerSW } from 'virtual:pwa-register';
import { Game } from './game/game';
import { isWorldId } from './core/types';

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
  const game = new Game(app, {
    e2e: params.has('e2e'),
    ...(seed ? { seed: Number(seed) } : {}),
    ...(isWorldId(world) ? { world } : {}),
  });
  game.start();
}

if ('serviceWorker' in navigator && !params.has('nosw')) registerSW({ immediate: true });
