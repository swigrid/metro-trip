/* Pictograms only: the game never shows letters to the child. */
import type { WorldId } from '../core/types';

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
  rotate: svg(
    '<rect x="14" y="6" width="20" height="34" rx="4" fill="none" stroke="#fff" stroke-width="3"/><path d="M6 30 Q4 44 20 44" stroke="#ffd23f" stroke-width="3" fill="none"/><path d="M16 40 L21 44 L16 48" stroke="#ffd23f" stroke-width="3" fill="none"/>',
  ),
  moon: svg(
    '<path d="M30 6 a17 17 0 1 0 12 26 a14 14 0 0 1 -12 -26" fill="#ffe08a"/><circle cx="12" cy="10" r="1.6" fill="#fff"/><circle cx="40" cy="8" r="1.2" fill="#fff"/><circle cx="6" cy="30" r="1.2" fill="#fff"/>',
  ),
};

/** Small train front used in the train picker, coloured per train set. */
export const trainIcon = (body: string, accent: string, stripe: string): string =>
  svg(
    `<rect x="8" y="6" width="32" height="34" rx="9" fill="${body}" stroke="#151a22" stroke-width="2"/><rect x="12" y="10" width="24" height="13" rx="3" fill="#1d2633"/><rect x="8" y="27" width="32" height="5" fill="${stripe}"/><rect x="10" y="33" width="28" height="5" rx="2" fill="${accent}"/><circle cx="15" cy="35.5" r="2" fill="#fff6c8"/><circle cx="33" cy="35.5" r="2" fill="#fff6c8"/><path d="M16 40 L12 46 M32 40 L36 46" stroke="#151a22" stroke-width="3" stroke-linecap="round"/><path d="M24 6 V1 M18 1 H30" stroke="#151a22" stroke-width="2.5" stroke-linecap="round"/>`,
  );
