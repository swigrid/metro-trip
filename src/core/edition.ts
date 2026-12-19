/*
 * The preview (https://swigrid.github.io/metro-trip/preview/) is the same game
 * built with PREVIEW=1 from the branch "preview": new things for the parents to
 * try before they go into the real game (see the README). It keeps everything
 * of its own on the device, so trying it on the child's tablet never touches
 * the child's real game: its own saved progress, its own recordings, and its
 * own service worker with its own cache (the scope of its folder).
 *
 * The landscape preview (ukážka krajiny, https://swigrid.github.io/metro-trip/ukazka-krajina/,
 * built with REAL=1 from the branch "ukazka-krajina", see docs/ukazka-krajina.md) is a
 * third edition of the same kind: realistic mountains and desert, with its own storage too.
 */
declare const __PREVIEW__: boolean;
declare const __REAL__: boolean;

/** True in the preview build. */
export const PREVIEW: boolean = typeof __PREVIEW__ !== 'undefined' && __PREVIEW__;

/** True in the landscape preview build (realistic mountains and desert). */
export const REAL_BUILD: boolean = typeof __REAL__ !== 'undefined' && __REAL__;

/** The start of every name the game keeps on the device (local storage, IndexedDB). */
export function storagePrefix(preview: boolean = PREVIEW, real: boolean = REAL_BUILD): string {
  return real ? 'metro-na-vylete-krajina' : preview ? 'metro-na-vylete-preview' : 'metro-na-vylete';
}
