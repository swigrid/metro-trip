import './ui/styles.css';
import { Game } from './game/game';
import { isWorldId } from './core/types';
import { PREVIEW } from './core/edition';
import type { KeyValueStore } from './core/save';
import type { Recordings } from './audio/recordings';
import { showPreviewBadge } from './ui/previewBadge';
import { lang } from './ui/i18n';
import { PARENT_TEXTS } from './ui/parentTexts';

// The App Store edition (STORE=1), as a literal so each build leaves out the other's code.
declare const __STORE__: boolean;

const app = document.getElementById('app')!;
const params = new URLSearchParams(location.search);

function fallback(): void {
  // Pictogram-free fallback is impossible here, but the parent reads this.
  app.innerHTML = `<p class="fallback">${PARENT_TEXTS[lang()].noWebGL}</p>`;
}

function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

async function boot(): Promise<void> {
  if (!hasWebGL()) {
    document.getElementById('boot')?.remove();
    return fallback();
  }
  // The app first puts together the progress kept in the web view, natively and in iCloud.
  let storage: KeyValueStore | null | undefined;
  let recordings: Recordings | undefined;
  if (__STORE__) {
    const { nativeSave, prepareSave } = await import('./native/saveMirror');
    storage = await prepareSave();
    // The parent's announcements as files of the app (with the native side only).
    if (nativeSave()) recordings = await (await import('./native/recordings')).prepareRecordings();
  }
  const seed = params.get('seed');
  const world = params.get('world');
  const mode = params.get('mode');
  const game = new Game(app, {
    e2e: params.has('e2e'),
    // The e2e tests keep the flat land and the line their seeds were written for, unless they ask
    // for the big moments and the land's relief (`&scenic`).
    flat: params.has('e2e') && !params.has('scenic'),
    sharp: params.has('sharp'),
    ...(seed ? { seed: Number(seed) } : {}),
    ...(isWorldId(world) ? { world } : {}),
    ...(mode === 'trip' || mode === 'driver' ? { mode } : {}),
    ...(storage !== undefined ? { storage } : {}),
    ...(recordings ? { recordings } : {}),
    // In the app the sound may start at once (the web view needs no first tap there).
    sound: __STORE__,
  });
  game.start();
  if (PREVIEW) showPreviewBadge(app);
  // The first frames are drawn: the loading icon fades away.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const boot = document.getElementById('boot');
      boot?.classList.add('gone');
      setTimeout(() => boot?.remove(), 500);
    }),
  );
  // The app's one line for its developers (shown in Xcode's console of a debug build only):
  // is the sound on without a tap, and what progress did the save bring.
  if (__STORE__)
    setTimeout(async () => {
      const m = (window as unknown as { __metro?: { state: Record<string, unknown> } }).__metro;
      const recorded = recordings ? (await recordings.list()).length : -1;
      const save = storage?.getItem('metro-na-vylete:v1');
      const d = save ? (JSON.parse(save) as { stickers?: unknown[]; trains?: unknown[] }) : null;
      console.warn(
        `[metro] sound=${String(m?.state.sound)} stickers=${d?.stickers?.length ?? 0} trains=${d?.trains?.length ?? 0}` +
          ` recordings=${recorded} screen=${innerWidth}x${innerHeight}@${devicePixelRatio} fps=${String(m?.state.fps)}`,
      );
    }, 8000);
}

void boot();

// A new version installs itself and the page reloads (autoUpdate). An app on the
// home screen can stay open in the background for days, so look for an update
// whenever it comes back to the front, not only when it starts. The App Store
// edition has everything inside and updates only through the App Store.
if (!__STORE__ && 'serviceWorker' in navigator && !params.has('nosw'))
  void import('virtual:pwa-register').then(({ registerSW }) =>
    registerSW({
      immediate: true,
      onRegisteredSW(_url, reg) {
        if (!reg) return;
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') reg.update().catch(() => undefined);
        });
      },
    }),
  );
