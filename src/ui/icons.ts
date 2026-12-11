/* Pictograms only: the game never shows letters to the child. */
import type { WorldId } from '../core/types';
import type { ChimneyShape } from '../render/trainSets';

const svg = (body: string, view = '0 0 48 48') => `<svg viewBox="${view}" aria-hidden="true">${body}</svg>`;

/**
 * A world as a place a parent can name in one short sentence ("ujo ide do
 * hôr", "k moru", "na farmu"): a round little picture of that place, the
 * same everywhere (the row of worlds, the junction buttons, a traveller's
 * bubble and badge, the album). See DEST_WORD in audio/phrases.ts for what
 * the voice says.
 */
const place = (id: string, sky: string, body: string) =>
  svg(
    `<defs><clipPath id="wp-${id}"><circle cx="24" cy="24" r="24"/></clipPath></defs>` +
      `<g clip-path="url(#wp-${id})"><rect width="48" height="48" fill="${sky}"/>${body}</g>`,
  );

export const WORLD_ICON: Record<WorldId, string> = {
  // The farm: a red barn and a cow in the grass.
  meadow: place(
    'meadow',
    '#9ad7ff',
    '<circle cx="38" cy="10" r="5" fill="#ffd23f"/><path d="M0 33 H48 V48 H0Z" fill="#5fae4a"/>' +
      '<path d="M6 21 L19 9 L32 21Z" fill="#9e2a22"/><rect x="8" y="20" width="22" height="18" fill="#d8342b"/>' +
      '<rect x="14" y="27" width="10" height="11" fill="#fff"/><path d="M14 27 L24 38 M24 27 L14 38" stroke="#d8342b" stroke-width="2"/>' +
      '<rect x="16.5" y="14.5" width="5" height="4" fill="#fff"/>' +
      '<path d="M32.5 40 v3.5 M35 40.5 v3.5 M38 40.5 v3.5 M40.5 40 v3.5" stroke="#151a22" stroke-width="1.5"/>' +
      '<ellipse cx="36.5" cy="37.5" rx="5.6" ry="3.6" fill="#fff" stroke="#151a22" stroke-width="1"/>' +
      '<circle cx="34.6" cy="36.6" r="1.5" fill="#151a22"/><circle cx="38.6" cy="38.4" r="1.3" fill="#151a22"/>' +
      '<ellipse cx="42" cy="35" rx="2.5" ry="2.3" fill="#fff" stroke="#151a22" stroke-width="1"/><circle cx="42.6" cy="34.6" r="0.6" fill="#151a22"/>',
  ),
  // The mountains: two peaks with snow on top, snow and firs below.
  mountains: place(
    'mountains',
    '#8fd0ff',
    '<path d="M-2 46 L19 9 L40 46Z" fill="#5f7fa0"/><path d="M19 9 L26.1 21.5 L22.5 19 L19.5 22.5 L16 19 L11.9 21.5Z" fill="#fff"/>' +
      '<path d="M24 46 L37 21 L52 46Z" fill="#7d98b5"/><path d="M37 21 L41.4 29.5 L39 27.5 L36.5 30 L34 28 L32.6 29.5Z" fill="#fff"/>' +
      '<path d="M0 40 Q14 36 26 40 T48 39 V48 H0Z" fill="#fff"/>' +
      '<path d="M7 41 L10.5 32 L14 41Z M31 42 L34 34.5 L37 42Z" fill="#2f7a3e"/>',
  ),
  // The sea: a sailing boat on the waves, the sun.
  sea: place(
    'sea',
    '#9ad7ff',
    '<circle cx="38" cy="11" r="6" fill="#ffd23f"/><path d="M0 30 H48 V48 H0Z" fill="#2f8fd4"/>' +
      '<path d="M24 7 V27 H36Z" fill="#fff" stroke="#151a22" stroke-width="1"/><path d="M22.5 11 V27 H13Z" fill="#ffd23f" stroke="#151a22" stroke-width="1"/>' +
      '<path d="M23.3 6 V29" stroke="#6b4a32" stroke-width="1.6"/><path d="M11 28 H37 L33 34 H15Z" fill="#d8342b"/>' +
      '<path d="M0 38 q4 -3 8 0 t8 0 t8 0 t8 0 t8 0 t8 0 M0 44 q4 -3 8 0 t8 0 t8 0 t8 0 t8 0 t8 0" stroke="#bfe6ff" stroke-width="2" fill="none"/>',
  ),
  // The city: tall houses with lit windows at night, the moon.
  city: place(
    'city',
    '#1f2c5a',
    '<path d="M38 4 a7 7 0 1 0 6.5 10.5 a5.5 5.5 0 0 1 -6.5 -10.5Z" fill="#ffe08a"/><g fill="#fff"><circle cx="10" cy="8" r="0.9"/><circle cx="26" cy="5" r="0.9"/><circle cx="19" cy="13" r="0.7"/></g>' +
      '<rect x="3" y="22" width="11" height="26" fill="#4f6fa8"/><rect x="15" y="12" width="12" height="36" fill="#7a5aa8"/>' +
      '<rect x="28" y="19" width="9" height="29" fill="#3f8fa0"/><rect x="38" y="27" width="10" height="21" fill="#4f6fa8"/>' +
      '<g fill="#ffd77a"><rect x="5.5" y="25" width="2.5" height="3"/><rect x="9.5" y="25" width="2.5" height="3"/><rect x="5.5" y="31" width="2.5" height="3"/><rect x="9.5" y="37" width="2.5" height="3"/>' +
      '<rect x="17.5" y="15" width="3" height="3"/><rect x="22" y="15" width="3" height="3"/><rect x="17.5" y="21" width="3" height="3"/><rect x="22" y="27" width="3" height="3"/><rect x="17.5" y="33" width="3" height="3"/><rect x="22" y="39" width="3" height="3"/>' +
      '<rect x="30.5" y="22" width="2.5" height="3"/><rect x="30.5" y="28" width="2.5" height="3"/><rect x="33.8" y="34" width="2.5" height="3"/><rect x="40.5" y="30" width="2.5" height="3"/><rect x="44" y="36" width="2.5" height="3"/></g>',
  ),
  // The desert: a pyramid in the sand, a cactus, the sun.
  desert: place(
    'desert',
    '#8fd0ff',
    '<circle cx="37" cy="11" r="6.5" fill="#ffd23f"/><path d="M5 38 L21 13 L37 38Z" fill="#e2b45c"/><path d="M21 13 L37 38 H26Z" fill="#c8954a"/>' +
      '<path d="M0 36 Q12 31 24 36 Q36 31 48 35 V48 H0Z" fill="#f0c878"/>' +
      '<path d="M38 44 V27 M38 35 H34 V30 M38 32 H42 V27" stroke="#2f8f45" stroke-width="3.4" stroke-linecap="round" fill="none"/>',
  ),
  // The jungle: a monkey hanging from a liana among big green leaves.
  jungle: place(
    'jungle',
    '#bfe8d0',
    '<circle cx="5" cy="19" r="11" fill="#2f7a35"/><circle cx="43" cy="17" r="12" fill="#2f7a35"/><path d="M0 30 Q24 22 48 30 V48 H0Z" fill="#3f9a45"/>' +
      '<path d="M0 48 Q4 33 17 35 Q8 40 7 48Z M48 48 Q44 31 31 35 Q40 40 41 48Z" fill="#5fc25a"/>' +
      '<path d="M24 0 Q21.5 8 24 15.5" stroke="#6b4a2a" stroke-width="1.8" fill="none"/><path d="M24 15 L23.2 19.5" stroke="#7a4e32" stroke-width="2.4" stroke-linecap="round"/>' +
      '<ellipse cx="23" cy="32" rx="4" ry="4.6" fill="#7a4e32"/><path d="M21 36 l-2 4 M25 36 l2 4" stroke="#7a4e32" stroke-width="2.4" stroke-linecap="round"/>' +
      '<path d="M26.6 34 Q32 35 31 29.5" stroke="#7a4e32" stroke-width="1.6" fill="none"/>' +
      '<circle cx="17.6" cy="23.5" r="1.9" fill="#e0b48a"/><circle cx="28.4" cy="23.5" r="1.9" fill="#e0b48a"/><circle cx="23" cy="24" r="5.4" fill="#7a4e32"/>' +
      '<ellipse cx="23" cy="25.4" rx="3.8" ry="3.2" fill="#e0b48a"/><circle cx="21.6" cy="24.4" r="0.8" fill="#151a22"/><circle cx="24.4" cy="24.4" r="0.8" fill="#151a22"/>' +
      '<path d="M21.8 26.8 Q23 27.8 24.2 26.8" stroke="#151a22" stroke-width="0.8" fill="none"/>',
  ),
  // The harbour: a big ship with containers at the quay, a crane.
  harbor: place(
    'harbor',
    '#9ad7ff',
    '<path d="M0 34 H48 V48 H0Z" fill="#2b6c9c"/><path d="M0 30 H14 V48 H0Z" fill="#8a929c"/>' +
      '<path d="M7 30 V7 H31" stroke="#f39c12" stroke-width="2.6" fill="none"/><path d="M7 12.5 L12.5 7" stroke="#f39c12" stroke-width="2"/>' +
      '<path d="M27 7 V15" stroke="#151a22" stroke-width="1"/><rect x="24.5" y="15" width="5" height="4" fill="#2ea84f"/>' +
      '<path d="M14 30 H46 L42 38 H17Z" fill="#2459a8"/><path d="M15.4 33.5 H44.6 L43.9 35 H16.2Z" fill="#d8342b"/>' +
      '<rect x="17.5" y="24" width="7" height="6" fill="#d8342b"/><rect x="25" y="24" width="7" height="6" fill="#ffd23f"/><rect x="32.5" y="24" width="6" height="6" fill="#2ea84f"/>' +
      '<rect x="21" y="19" width="7" height="5" fill="#2e86de"/><rect x="39.5" y="21" width="4" height="9" fill="#fff"/>' +
      '<path d="M16 42 q4 -2.5 8 0 t8 0 t8 0" stroke="#bfe6ff" stroke-width="1.8" fill="none"/>',
  ),
  // The rainbow: a rainbow over a green hill, a little cloud at each end.
  rainbow: place(
    'rainbow',
    '#9ad7ff',
    '<path d="M0 40 Q24 32 48 40 V48 H0Z" fill="#5fae4a"/>' +
      '<g fill="none" stroke-width="3.6"><path d="M4 40 a20 20 0 0 1 40 0" stroke="#ff3b30"/><path d="M7.6 40 a16.4 16.4 0 0 1 32.8 0" stroke="#ffcc00"/>' +
      '<path d="M11.2 40 a12.8 12.8 0 0 1 25.6 0" stroke="#34c759"/><path d="M14.8 40 a9.2 9.2 0 0 1 18.4 0" stroke="#32ade6"/><path d="M18.4 40 a5.6 5.6 0 0 1 11.2 0" stroke="#8e44ad"/></g>' +
      '<ellipse cx="6" cy="39" rx="7.5" ry="4.6" fill="#fff"/><ellipse cx="42" cy="39" rx="7.5" ry="4.6" fill="#fff"/>',
  ),
  // The North Pole at Christmas: a decorated tree with a star and presents in the snow, night sky.
  christmas: place(
    'christmas',
    '#1b2a6b',
    '<path d="M0 15 Q12 7 24 13 T48 10 V17 Q36 21 24 18 T0 22Z" fill="#3ee08a" opacity="0.45"/>' +
      '<g fill="#fff"><circle cx="8" cy="7" r="0.9"/><circle cx="41" cy="5" r="0.9"/><circle cx="35" cy="22" r="0.7"/><circle cx="11" cy="26" r="0.7"/></g>' +
      '<path d="M0 38 Q24 33 48 38 V48 H0Z" fill="#f2f6fc"/><rect x="22" y="36" width="4" height="5" fill="#6b4a32"/>' +
      '<path d="M24 9 L33 21 H29 L36 30 H31 L38 38 H10 L17 30 H12 L19 21 H15Z" fill="#1f8a4c"/>' +
      '<path d="M24 3.5 l1.6 3.4 3.7 0.4 -2.8 2.5 0.8 3.6 -3.3 -1.9 -3.3 1.9 0.8 -3.6 -2.8 -2.5 3.7 -0.4Z" fill="#ffd23f"/>' +
      '<circle cx="20" cy="24" r="1.7" fill="#d8342b"/><circle cx="28" cy="27" r="1.7" fill="#ffd23f"/><circle cx="18" cy="34" r="1.7" fill="#2e86de"/><circle cx="30.5" cy="34" r="1.7" fill="#d8342b"/><circle cx="24" cy="18" r="1.4" fill="#fff"/>' +
      '<rect x="5" y="37" width="10" height="8.5" fill="#d8342b"/><rect x="9.2" y="37" width="1.7" height="8.5" fill="#ffd23f"/><rect x="33" y="38" width="9" height="7.5" fill="#2e86de"/><rect x="36.7" y="38" width="1.7" height="7.5" fill="#fff"/>',
  ),
};

export const ICON = {
  stop: svg('<rect x="13" y="13" width="22" height="22" rx="3" fill="#fff"/>'),
  go: svg('<path d="M16 10 L38 24 L16 38Z" fill="#fff"/>'),
  chase: svg(
    '<g fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round"><rect x="13" y="8" width="22" height="24" rx="5"/><rect x="17" y="12" width="14" height="9" rx="2"/><path d="M17 38 L13 44 M31 38 L35 44 M16 32 V38 H32 V32"/></g>',
  ),
  side: svg(
    '<g fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round"><path d="M3 16 H38 Q45 16 45 24 V32 H3Z"/><path d="M8 21 H14 M19 21 H25 M30 21 H36"/><circle cx="12" cy="36" r="3"/><circle cx="36" cy="36" r="3"/></g>',
  ),
  cab: svg(
    '<g fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round"><path d="M6 12 H42 L38 32 H10Z"/><path d="M24 32 V40 M16 40 H32"/><path d="M14 26 Q24 18 34 26"/></g>',
  ),
  bird: svg(
    '<g fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M6 20 Q14 12 24 20 Q34 12 42 20"/><path d="M24 26 V42 M18 36 L24 42 L30 36"/></g>',
  ),
  arrowLeft: svg(
    '<path d="M40 28 Q40 10 16 10 L16 4 L4 14 L16 24 L16 18 Q32 18 32 28Z" fill="#ffd23f" stroke="#151a22" stroke-width="2"/>',
    '0 0 48 32',
  ),
  arrowRight: svg(
    '<path d="M8 28 Q8 10 32 10 L32 4 L44 14 L32 24 L32 18 Q16 18 16 28Z" fill="#ffd23f" stroke="#151a22" stroke-width="2"/>',
    '0 0 48 32',
  ),
  /** A magnifying glass: "look for this" (by the seek-and-find's cloud). */
  magnifier: svg(
    '<circle cx="20" cy="20" r="12" fill="#e9f6ff" stroke="#151a22" stroke-width="5"/><path d="M14 16 a7 7 0 0 1 6 -5" stroke="#fff" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M29.5 29.5 L41 41" stroke="#151a22" stroke-width="9" stroke-linecap="round"/><path d="M30.5 30.5 L40 40" stroke="#f39c12" stroke-width="5" stroke-linecap="round"/>',
  ),
  /** A hand with its finger out, tapping (the fingertip at the top, at x 22.5). */
  hand: svg(
    '<path d="M19 6 a3.5 3.5 0 0 1 7 0 V22 l1 -0.5 a3.3 3.3 0 0 1 4.6 2.2 l0.4 -0.2 a3.3 3.3 0 0 1 4.6 2.4 l0.3 -0.1 a3.2 3.2 0 0 1 4.2 3 V34 c0 7 -5 12 -12 12 h-3 c-5 0 -8 -3 -10.5 -7 L9.5 31 a3.4 3.4 0 0 1 5.6 -3.8 L19 32Z" fill="#fff" stroke="#151a22" stroke-width="2.4" stroke-linejoin="round"/>',
  ),
  arrowStraight: svg(
    '<path d="M24 2 L36 14 H29 V30 H19 V14 H12Z" fill="#ffd23f" stroke="#151a22" stroke-width="2"/>',
    '0 0 48 32',
  ),
  sound: svg(
    '<path d="M8 18 H16 L27 9 V39 L16 30 H8Z" fill="#fff"/><path d="M32 17 Q37 24 32 31 M36 12 Q44 24 36 36" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/>',
  ),
  /** Twin air horns of a metro train, with sound waves. */
  horn: svg(
    '<path d="M7 10 V38" stroke="#151a22" stroke-width="3.5" stroke-linecap="round"/><path d="M8 13 H17 L35 6 V24 L17 17 H8Z" fill="#151a22"/><path d="M8 29 H16 L30 23 V39 L16 33 H8Z" fill="#151a22"/><g fill="none" stroke="#151a22" stroke-width="3" stroke-linecap="round"><path d="M39 10 Q42 15 39 20"/><path d="M35 27 Q38 31 35 35"/><path d="M41 25 Q45 31 41 37"/></g>',
  ),
  /** Steam whistle blowing a white cloud. */
  whistle: svg(
    '<path d="M15 16 Q22 6 29 16Z" fill="#151a22"/><rect x="15" y="15" width="14" height="17" rx="2" fill="#151a22"/><rect x="13" y="23" width="18" height="3" fill="#ffb21f"/><rect x="20" y="32" width="4" height="11" fill="#151a22"/><path d="M24 38 H35" stroke="#151a22" stroke-width="3" stroke-linecap="round"/><g fill="#fff" stroke="#151a22" stroke-width="1.5"><circle cx="35" cy="19" r="5"/><circle cx="40" cy="12" r="6"/><circle cx="43" cy="21" r="4"/></g>',
  ),
  /** Open the doors: two door leaves slid apart, a lit doorway and arrows pointing out. */
  doorsOpen: svg(
    '<rect x="13" y="5" width="22" height="39" rx="3" fill="#151a22"/><rect x="15.5" y="7.5" width="17" height="34" rx="1.5" fill="#ffe08a"/><rect x="15.5" y="7.5" width="4.5" height="34" rx="1" fill="#fff"/><rect x="28" y="7.5" width="4.5" height="34" rx="1" fill="#fff"/><path d="M21.5 41.5 h5" stroke="#ffb21f" stroke-width="2"/><g fill="#ffd23f" stroke="#151a22" stroke-width="2" stroke-linejoin="round"><path d="M11 15 L2 24.5 L11 34Z"/><path d="M37 15 L46 24.5 L37 34Z"/></g>',
  ),
  /** Close the doors: the two leaves meet in the middle, arrows pointing in. */
  doorsClose: svg(
    '<rect x="13" y="5" width="22" height="39" rx="3" fill="#151a22"/><rect x="15.5" y="7.5" width="8" height="34" rx="1" fill="#fff"/><rect x="24.5" y="7.5" width="8" height="34" rx="1" fill="#fff"/><rect x="17" y="11" width="5" height="11" rx="1" fill="#7fc4ff"/><rect x="26" y="11" width="5" height="11" rx="1" fill="#7fc4ff"/><g fill="#ffd23f" stroke="#151a22" stroke-width="2" stroke-linejoin="round"><path d="M2 15 L11 24.5 L2 34Z"/><path d="M46 15 L37 24.5 L46 34Z"/></g>',
  ),
  /** The sticker album: an open book with a star sticker on each page. */
  album: svg(
    '<path d="M24 12 Q15 7 5 9 V40 Q15 38 24 42 Q33 38 43 40 V9 Q33 7 24 12Z" fill="#fff" stroke="#151a22" stroke-width="2.4" stroke-linejoin="round"/><path d="M24 12 V42" stroke="#151a22" stroke-width="2"/><path d="M14 17 l2 4.3 4.6 .5 -3.5 3.1 1 4.6 -4.1 -2.4 -4.1 2.4 1 -4.6 -3.5 -3.1 4.6 -.5Z" fill="#ffd23f" stroke="#151a22" stroke-width="1.2" stroke-linejoin="round"/><rect x="28" y="17" width="10" height="10" rx="2" fill="#ff5aa8" stroke="#151a22" stroke-width="1.2" transform="rotate(8 33 22)"/><rect x="9" y="31" width="10" height="4" rx="1" fill="#2e86de"/><rect x="29" y="31" width="10" height="4" rx="1" fill="#2ea84f"/>',
  ),
  /** The driver mode: a train driver's face under a peaked cap with a wheel badge. */
  driver: svg(
    '<circle cx="24" cy="44" r="16" fill="#2e86de"/><path d="M14 36 L24 42 L34 36" stroke="#fff" stroke-width="2.5" fill="none"/><circle cx="24" cy="25" r="11" fill="#f1c6a5" stroke="#151a22" stroke-width="2"/><circle cx="20" cy="25" r="1.6" fill="#151a22"/><circle cx="28" cy="25" r="1.6" fill="#151a22"/><path d="M19.5 30 q4.5 3.5 9 0" stroke="#151a22" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M9 17 Q10 6 24 6 Q38 6 39 17Z" fill="#1d2a5a" stroke="#151a22" stroke-width="2" stroke-linejoin="round"/><path d="M8 17 H40 Q41 21 36 21 H12 Q7 21 8 17Z" fill="#151a22"/><circle cx="24" cy="12" r="3.6" fill="#ffd23f" stroke="#151a22" stroke-width="1.2"/><path d="M24 8.4 V15.6 M20.4 12 H27.6" stroke="#151a22" stroke-width="1"/>',
  ),
  /** The trip mode: the train riding along by itself under a cloud and the sun. */
  trip: svg(
    '<circle cx="36" cy="10" r="6" fill="#ffc93c"/><g fill="#fff" stroke="#9aa3ad" stroke-width="1.2"><circle cx="13" cy="11" r="5"/><circle cx="20" cy="8" r="6"/><circle cx="27" cy="12" r="4.5"/></g><rect x="12" y="18" width="24" height="23" rx="7" fill="#eef1f4" stroke="#151a22" stroke-width="2"/><rect x="15" y="21" width="18" height="9" rx="2" fill="#1d2633"/><rect x="12" y="32" width="24" height="3.5" fill="#1f9d55"/><circle cx="17" cy="37.5" r="1.6" fill="#fff6c8"/><circle cx="31" cy="37.5" r="1.6" fill="#fff6c8"/><path d="M17 41 L13 46 M31 41 L35 46" stroke="#151a22" stroke-width="2.6" stroke-linecap="round"/><path d="M4 46 H44" stroke="#6b4a2a" stroke-width="2"/>',
  ),
  /** A light signal on red: tap it and it turns green. */
  signal: svg(
    '<rect x="21.5" y="30" width="5" height="16" fill="#3b4250"/><rect x="14" y="3" width="20" height="30" rx="6" fill="#1d2129" stroke="#fff" stroke-width="2"/><circle cx="24" cy="12" r="6" fill="#ff2d1f"/><circle cx="24" cy="12" r="2.2" fill="#ffb3a8"/><circle cx="24" cy="25" r="6" fill="#123d22"/>',
  ),
  /** Close an overlay: a cross (a sign, not a letter). */
  close: svg('<path d="M14 14 L34 34 M34 14 L14 34" stroke="#fff" stroke-width="5" stroke-linecap="round"/>'),
  /** The train asleep at the end of the day: its front with closed eyes and a nightcap. */
  sleepyTrain: svg(
    '<rect x="8" y="12" width="32" height="30" rx="9" fill="#e9edf2" stroke="#151a22" stroke-width="2"/><path d="M14 24 q4 4 8 0 M26 24 q4 4 8 0" stroke="#151a22" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M20 33 q4 2 8 0" stroke="#151a22" stroke-width="2" fill="none" stroke-linecap="round"/><rect x="8" y="36" width="32" height="3" fill="#43a047"/><path d="M10 13 Q20 0 38 10 Q30 6 24 10Z" fill="#1e88e5" stroke="#151a22" stroke-width="1.5"/><circle cx="40" cy="10" r="3" fill="#fff" stroke="#151a22" stroke-width="1.2"/><path d="M14 42 L11 47 M34 42 L37 47" stroke="#151a22" stroke-width="2.6" stroke-linecap="round"/>',
  ),
  moon: svg(
    '<path d="M30 6 a17 17 0 1 0 12 26 a14 14 0 0 1 -12 -26" fill="#ffe08a"/><circle cx="12" cy="10" r="1.6" fill="#fff"/><circle cx="40" cy="8" r="1.2" fill="#fff"/><circle cx="6" cy="30" r="1.2" fill="#fff"/>',
  ),
};

/** What a special electric train adds to its pictogram (see render/trainSets.ts MetroStyle). */
const TRAIN_EXTRA: Record<string, string> = {
  tram: '<rect x="15" y="2" width="18" height="5" rx="1.5" fill="#5b4a3a" stroke="#151a22" stroke-width="1.5"/><circle cx="24" cy="35.5" r="3.2" fill="#fff6c8" stroke="#151a22" stroke-width="1"/>',
  plough:
    '<path d="M6 46 L24 37 L42 46Z" fill="#ffd23f" stroke="#151a22" stroke-width="2" stroke-linejoin="round"/><path d="M13 44 L17 40 M22 41 L24 39.5 L26 41 M31 40 L35 44" stroke="#151a22" stroke-width="2"/><rect x="21" y="0.5" width="6" height="4" rx="1.5" fill="#ffa51f" stroke="#151a22" stroke-width="1.2"/>',
  night:
    '<path d="M13 13 l1 2 2 .3 -1.5 1.4 .4 2 -1.9 -1 -1.9 1 .4 -2 -1.5 -1.4 2 -.3Z M33 11 a4 4 0 1 0 3 6 a3 3 0 0 1 -3 -6" fill="#f2c94c"/>',
  rainbow:
    '<path d="M8 27 H40 V29 H8Z" fill="#f39c12"/><path d="M8 29 H40 V31 H8Z" fill="#f6c218"/><path d="M8 31 H40 V32 H8Z" fill="#2ea84f"/><rect x="10" y="33" width="28" height="5" rx="2" fill="#2e86de"/><circle cx="15" cy="35.5" r="2" fill="#fff6c8"/><circle cx="33" cy="35.5" r="2" fill="#fff6c8"/>',
};

/** Small train front used in the depot, coloured per train set. */
export const trainIcon = (body: string, accent: string, stripe: string, style?: string): string =>
  svg(
    `<rect x="8" y="6" width="32" height="34" rx="9" fill="${body}" stroke="#151a22" stroke-width="2"/><rect x="12" y="10" width="24" height="13" rx="3" fill="#1d2633"/><rect x="8" y="27" width="32" height="5" fill="${stripe}"/><rect x="10" y="33" width="28" height="5" rx="2" fill="${accent}"/>` +
      (style === 'tram'
        ? ''
        : `<circle cx="15" cy="35.5" r="2" fill="#fff6c8"/><circle cx="33" cy="35.5" r="2" fill="#fff6c8"/>`) +
      `<path d="M16 40 L12 46 M32 40 L36 46" stroke="#151a22" stroke-width="3" stroke-linecap="round"/><path d="M24 6 V1 M18 1 H30" stroke="#151a22" stroke-width="2.5" stroke-linecap="round"/>` +
      (style ? (TRAIN_EXTRA[style] ?? '') : ''),
  );

/** A traveller with a hat and a backpack (the badge of a passenger riding along). */
export interface PersonColors {
  shirt: string;
  trousers: string;
  hat: string;
  bag: string;
  skin: string;
  hair: string;
}

export const personIcon = (c: PersonColors): string =>
  svg(
    `<rect x="11" y="22" width="9" height="15" rx="2.5" fill="${c.bag}" stroke="#151a22" stroke-width="1.5"/>` +
      `<rect x="17" y="34" width="5.5" height="11" rx="2" fill="${c.trousers}"/><rect x="25.5" y="34" width="5.5" height="11" rx="2" fill="${c.trousers}"/>` +
      `<rect x="15" y="20" width="18" height="17" rx="5" fill="${c.shirt}" stroke="#151a22" stroke-width="1.5"/>` +
      `<path d="M31 22 L38 13" stroke="${c.shirt}" stroke-width="5" stroke-linecap="round"/><circle cx="38.5" cy="12" r="2.6" fill="${c.skin}"/>` +
      `<circle cx="24" cy="13" r="6.5" fill="${c.skin}" stroke="#151a22" stroke-width="1.2"/>` +
      `<path d="M17.5 12 Q18 6 24 6 Q30 6 30.5 12Z" fill="${c.hair}"/>` +
      `<rect x="14" y="7" width="20" height="2.6" rx="1.3" fill="${c.hat}" stroke="#151a22" stroke-width="1"/><path d="M18 7.5 Q18 1 24 1 Q30 1 30 7.5Z" fill="${c.hat}" stroke="#151a22" stroke-width="1"/>` +
      `<circle cx="21.8" cy="13.5" r="1" fill="#151a22"/><circle cx="26.2" cy="13.5" r="1" fill="#151a22"/><path d="M21.5 16.5 q2.5 2 5 0" stroke="#151a22" stroke-width="1.2" fill="none" stroke-linecap="round"/>`,
  );

export interface SteamIconColors {
  boiler: string;
  smokebox: string;
  cab: string;
  trim: string;
  wheels: string;
}

const CHIMNEY_ICON: Record<ChimneyShape, (c: SteamIconColors) => string> = {
  stack: (c) =>
    `<rect x="34" y="11" width="5" height="10" fill="${c.smokebox}" stroke="#151a22" stroke-width="1.5"/><rect x="32.5" y="9.5" width="8" height="3" rx="1" fill="${c.trim}" stroke="#151a22" stroke-width="1"/>`,
  balloon: (c) =>
    `<path d="M34.5 21 V16 L30.5 8.5 H42.5 L38.5 16 V21Z" fill="${c.smokebox}" stroke="#151a22" stroke-width="1.5" stroke-linejoin="round"/>`,
  capped: (c) =>
    `<rect x="34" y="15" width="5" height="6" fill="${c.smokebox}" stroke="#151a22" stroke-width="1.5"/><rect x="32.5" y="13.5" width="8" height="3" rx="1" fill="${c.trim}" stroke="#151a22" stroke-width="1"/>`,
  bell: (c) =>
    `<path d="M34.5 21 V17 Q33.5 13.5 32 10.5 H41 Q39.5 13.5 38.5 17 V21Z" fill="${c.smokebox}" stroke="#151a22" stroke-width="1.5" stroke-linejoin="round"/>`,
};

/** Side view of a steam locomotive with a puff of smoke, coloured per train set. */
export const steamIcon = (c: SteamIconColors, chimney: ChimneyShape, cowcatcher: boolean): string =>
  svg(
    `<g fill="#eef1f5" stroke="#9aa3ad" stroke-width="1"><circle cx="31" cy="6.5" r="4"/><circle cx="23.5" cy="4.5" r="3"/><circle cx="17.5" cy="3.5" r="2.2"/></g>` +
      CHIMNEY_ICON[chimney](c) +
      `<rect x="15" y="20" width="24" height="11" rx="4" fill="${c.boiler}" stroke="#151a22" stroke-width="2"/>` +
      `<path d="M23 20.5 V30.5 M31 20.5 V30.5" stroke="${c.trim}" stroke-width="2"/>` +
      `<path d="M25 20.5 a3.2 3.2 0 0 1 6.4 0Z" fill="${c.trim}" stroke="#151a22" stroke-width="1"/>` +
      `<rect x="36" y="19.5" width="6.5" height="12" rx="2" fill="${c.smokebox}" stroke="#151a22" stroke-width="2"/>` +
      `<rect x="40.5" y="15.5" width="4" height="4" rx="1" fill="#fff6c8" stroke="#151a22" stroke-width="1"/>` +
      `<rect x="4" y="12.5" width="12.5" height="18.5" rx="1.5" fill="${c.cab}" stroke="#151a22" stroke-width="2"/>` +
      `<rect x="7" y="15.5" width="6.5" height="6.5" rx="1" fill="#1d2633"/>` +
      `<path d="M2.5 12.5 H18" stroke="#151a22" stroke-width="3" stroke-linecap="round"/>` +
      `<rect x="2.5" y="31" width="42" height="3" fill="#151a22"/>` +
      (cowcatcher
        ? `<path d="M42 34 L47 41.5 H40Z" fill="${c.trim}" stroke="#151a22" stroke-width="1.5" stroke-linejoin="round"/>`
        : '') +
      `<g fill="${c.wheels}" stroke="#151a22" stroke-width="2"><circle cx="12" cy="38.5" r="5.5"/><circle cx="25" cy="38.5" r="5.5"/><circle cx="37" cy="40" r="3.5"/></g>` +
      `<g fill="#151a22"><circle cx="12" cy="38.5" r="1.4"/><circle cx="25" cy="38.5" r="1.4"/></g>` +
      `<path d="M12 41 H25" stroke="#c9ced6" stroke-width="2" stroke-linecap="round"/>`,
  );
