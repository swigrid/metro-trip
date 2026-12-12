/*
 * The preview (https://swigrid.github.io/metro-trip/preview/) is the same game
 * built with PREVIEW=1 from the branch "preview": new things for the parents to
 * try before they go into the real game (see the README). It keeps everything
 * of its own on the device, so trying it on the child's tablet never touches
 * the child's real game: its own saved progress, its own recordings, and its
 * own service worker with its own cache (the scope of its folder).
 */
declare const __PREVIEW__: boolean;

/** True in the preview build. */
export const PREVIEW: boolean = typeof __PREVIEW__ !== 'undefined' && __PREVIEW__;

/** The start of every name the game keeps on the device (local storage, IndexedDB). */
export function storagePrefix(preview: boolean = PREVIEW): string {
  return preview ? 'metro-na-vylete-preview' : 'metro-na-vylete';
}

declare const __STORE__: boolean;

/**
 * True in the App Store edition (built with STORE=1 and wrapped by
 * Capacitor, see ios/): no service worker or web updates, sound from the
 * start, and the progress mirrored natively (see native/saveMirror.ts).
 */
export const STORE: boolean = typeof __STORE__ !== 'undefined' && __STORE__;
