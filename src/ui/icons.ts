/* Pictograms only: the game never shows letters to the child. */
import type { WorldId } from '../core/types';
import type { ChimneyShape } from '../render/trainSets';

const svg = (body: string, view = '0 0 48 48') => `<svg viewBox="${view}" aria-hidden="true">${body}</svg>`;

export const WORLD_ICON: Record<WorldId, string> = {
  meadow: svg(
    '<circle cx="35" cy="12" r="7" fill="#ffc93c"/><path d="M2 42 Q24 24 46 42Z" fill="#5fae4a"/><path d="M2 42 H46 V46 H2Z" fill="#3f9bd8"/><path d="M15 36 V26" stroke="#7a4e32" stroke-width="3"/><circle cx="15" cy="22" r="7" fill="#3f9a4a"/>',
  ),
  mountains: svg(
    '<path d="M2 42 L17 14 L26 28 L33 19 L46 42Z" fill="#8a9aa8"/><path d="M17 14 L21.5 22.5 L12.5 22.5Z M33 19 L36.5 25 L29.5 25Z" fill="#fff"/><g stroke="#7fc4ff" stroke-width="2.5" stroke-linecap="round"><path d="M39 3 V15 M33 9 H45 M35 5 L43 13 M43 5 L35 13"/></g>',
  ),
  sea: svg(
    '<circle cx="24" cy="30" r="10" fill="#ff9a4d"/><path d="M2 32 H46 V46 H2Z" fill="#2f8fd4"/><path d="M2 35 q6 -4 11 0 t11 0 t11 0 t11 0" stroke="#bfe6ff" stroke-width="2.5" fill="none"/><path d="M8 14 h4 v16 h-4z" fill="#fff"/><path d="M8 18 h4 v4 h-4z M8 26 h4 v4 h-4z" fill="#d8342b"/><circle cx="10" cy="12" r="2.6" fill="#ffe08a"/>',
  ),
  city: svg(
    '<path d="M37 5 a8 8 0 1 0 7 11 a6.5 6.5 0 0 1 -7 -11" fill="#ffe08a"/><rect x="4" y="20" width="11" height="26" fill="#4a5568"/><rect x="17" y="11" width="13" height="35" fill="#5b6a85"/><rect x="32" y="24" width="12" height="22" fill="#4a5568"/><g fill="#ffd77a"><rect x="7" y="24" width="3" height="3"/><rect x="7" y="32" width="3" height="3"/><rect x="20" y="15" width="3" height="3"/><rect x="25" y="22" width="3" height="3"/><rect x="20" y="31" width="3" height="3"/><rect x="35" y="28" width="3" height="3"/><rect x="39" y="36" width="3" height="3"/></g>',
  ),
  desert: svg(
    '<circle cx="34" cy="12" r="8" fill="#ffd23f"/><path d="M2 44 Q14 30 26 38 Q36 30 46 40 V46 H2Z" fill="#e1b874"/><path d="M12 40 V22 M12 30 H7 V24 M12 27 H17 V21" stroke="#3f8f45" stroke-width="4" stroke-linecap="round" fill="none"/>',
  ),
  jungle: svg(
    '<path d="M2 46 V30 Q12 22 24 30 Q36 20 46 30 V46Z" fill="#2f7a35"/><path d="M14 44 V24" stroke="#6b4a2a" stroke-width="3"/><path d="M14 24 Q4 20 2 26 M14 24 Q22 16 30 22 M14 24 Q10 12 18 8 M14 24 Q26 26 26 34" stroke="#3fae4a" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="36" cy="14" r="5" fill="#d8342b"/><path d="M36 9 l4 -4" stroke="#ffd23f" stroke-width="3"/>',
  ),
  harbor: svg(
    '<path d="M2 36 H46 V46 H2Z" fill="#2b6c9c"/><path d="M8 34 H34 L30 40 H12Z" fill="#d8342b"/><rect x="14" y="27" width="6" height="7" fill="#f6c218"/><rect x="21" y="27" width="6" height="7" fill="#2e86de"/><path d="M38 34 V6 H30 M38 10 L28 10 M32 10 V20" stroke="#f39c12" stroke-width="3" fill="none"/><rect x="29" y="20" width="6" height="5" fill="#2ea84f"/>',
  ),
  rainbow: svg(
    '<path d="M4 38 a20 20 0 0 1 40 0" stroke="#ff3b30" stroke-width="4" fill="none"/><path d="M8 38 a16 16 0 0 1 32 0" stroke="#ffcc00" stroke-width="4" fill="none"/><path d="M12 38 a12 12 0 0 1 24 0" stroke="#34c759" stroke-width="4" fill="none"/><path d="M16 38 a8 8 0 0 1 16 0" stroke="#32ade6" stroke-width="4" fill="none"/><ellipse cx="13" cy="14" rx="10" ry="6" fill="#c9d1d9"/><g stroke="#7fc4ff" stroke-width="2.5" stroke-linecap="round"><path d="M8 24 l-2 5 M14 24 l-2 5 M20 24 l-2 5"/></g>',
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
