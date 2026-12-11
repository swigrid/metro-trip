/*
 * Sticker pictures for the album (our own drawings, no letters). Every
 * sticker of core/album.ts has one; an empty place on a page shows the same
 * picture as a dark silhouette.
 */
import type { StickerId } from '../core/album';

const svg = (body: string) => `<svg viewBox="0 0 48 48" aria-hidden="true">${body}</svg>`;

export const STICKER_ART: Record<StickerId, string> = {
  cow: svg(
    '<rect x="10" y="30" width="4" height="10" rx="1.5" fill="#3a3a3a"/><rect x="30" y="30" width="4" height="10" rx="1.5" fill="#3a3a3a"/><rect x="18" y="31" width="4" height="9" rx="1.5" fill="#3a3a3a"/><rect x="8" y="17" width="30" height="16" rx="7" fill="#fff"/><path d="M14 18 q5 6 0 10 q-4 -3 -3 -8Z M25 22 q5 -2 6 4 q-4 3 -7 0Z" fill="#2b2b2b"/><rect x="33" y="11" width="11" height="13" rx="5" fill="#fff"/><rect x="34" y="19" width="10" height="7" rx="3.5" fill="#f4a6b8"/><circle cx="37" cy="23" r="0.9" fill="#7a3a4a"/><circle cx="41" cy="23" r="0.9" fill="#7a3a4a"/><circle cx="36.5" cy="15" r="1.2" fill="#222"/><circle cx="41" cy="15" r="1.2" fill="#222"/><path d="M34 11 l-3 -4 M43 11 l3 -4" stroke="#e1c38a" stroke-width="2.4" stroke-linecap="round"/><path d="M8 20 q-4 4 -2 10" stroke="#2b2b2b" stroke-width="1.8" fill="none" stroke-linecap="round"/>',
  ),
  sheep: svg(
    '<rect x="13" y="30" width="3.5" height="10" rx="1.5" fill="#2b2b2b"/><rect x="27" y="30" width="3.5" height="10" rx="1.5" fill="#2b2b2b"/><g fill="#f5f2ea"><circle cx="13" cy="24" r="7"/><circle cx="21" cy="19" r="8"/><circle cx="29" cy="24" r="7"/><circle cx="21" cy="28" r="7"/><circle cx="14" cy="18" r="5"/><circle cx="28" cy="18" r="5"/></g><ellipse cx="37" cy="21" rx="5.5" ry="6.5" fill="#2b2b2b"/><circle cx="35.5" cy="19.5" r="1.3" fill="#fff"/><circle cx="39" cy="19.5" r="1.3" fill="#fff"/><path d="M32 17 q-3 -1 -4 2 M42 17 q3 -1 4 2" stroke="#2b2b2b" stroke-width="2.4" stroke-linecap="round" fill="none"/>',
  ),
  duck: svg(
    '<path d="M2 38 q6 -4 11 0 t11 0 t11 0 t11 0 V46 H2Z" fill="#3f9bd8"/><path d="M8 30 q2 10 18 9 q14 -1 14 -10 q-8 2 -14 -2Z" fill="#ffd23f"/><circle cx="17" cy="20" r="8" fill="#ffd23f"/><path d="M24 19 l9 2 l-9 3Z" fill="#ff8a1f"/><circle cx="18" cy="17.5" r="1.6" fill="#222"/><path d="M27 31 q6 -1 8 -5" stroke="#e6b416" stroke-width="2" fill="none" stroke-linecap="round"/>',
  ),
  windmill: svg(
    '<path d="M2 44 Q24 34 46 44 V46 H2Z" fill="#5fae4a"/><path d="M19 42 L21.5 20 H26.5 L29 42Z" fill="#f2ead8"/><rect x="21.5" y="34" width="5" height="8" rx="2.5" fill="#7a4e32"/><path d="M20 20 L24 13 L28 20Z" fill="#c0392b"/><g transform="rotate(20 24 18)"><path d="M24 18 L24 2 L30 3 L28 18Z M24 18 L40 18 L39 24 L24 22Z M24 18 L24 34 L18 33 L20 18Z M24 18 L8 18 L9 12 L24 14Z" fill="#fff" stroke="#9aa3ad" stroke-width="1"/></g><circle cx="24" cy="18" r="2.4" fill="#5b4a3a"/>',
  ),
  snowman: svg(
    '<circle cx="24" cy="35" r="10" fill="#fff" stroke="#c9d6e3" stroke-width="1.5"/><circle cx="24" cy="20" r="7.5" fill="#fff" stroke="#c9d6e3" stroke-width="1.5"/><rect x="17" y="6" width="14" height="3" rx="1" fill="#2b2f36"/><rect x="19.5" y="-1" width="9" height="8" fill="#2b2f36"/><path d="M24 20.5 l7 1.5 l-7 1.5Z" fill="#ff8a1f"/><circle cx="21.5" cy="18" r="1.2" fill="#222"/><circle cx="26.5" cy="18" r="1.2" fill="#222"/><path d="M17 26 q7 4 14 0 l1 3 q-3 1 -3 7 h-3 q0 -4 1 -6 q-5 1 -9 -1Z" fill="#d8342b"/><circle cx="24" cy="33" r="1.2" fill="#2b2f36"/><circle cx="24" cy="38" r="1.2" fill="#2b2f36"/>',
  ),
  chalet: svg(
    '<rect x="9" y="24" width="30" height="18" fill="#a0673b"/><path d="M9 28 H39 M9 32 H39 M9 36 H39" stroke="#7d4c27" stroke-width="1.2"/><path d="M4 26 L24 9 L44 26Z" fill="#6b3a1f"/><path d="M4 26 L24 9 L44 26 L40 26 L24 13 L8 26Z" fill="#fff"/><path d="M8 25 q4 3 8 0 q4 3 8 0 q4 3 8 0 q4 3 8 0" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/><rect x="20" y="31" width="8" height="11" fill="#5b3a1f"/><rect x="12" y="29" width="5" height="5" fill="#ffd77a"/><rect x="31" y="29" width="5" height="5" fill="#ffd77a"/><rect x="31" y="9" width="4" height="9" fill="#5b4a3a"/>',
  ),
  deer: svg(
    '<rect x="13" y="30" width="3" height="12" rx="1.5" fill="#8a5a33"/><rect x="28" y="30" width="3" height="12" rx="1.5" fill="#8a5a33"/><rect x="18" y="31" width="3" height="11" rx="1.5" fill="#7a4a28"/><ellipse cx="22" cy="27" rx="12" ry="7" fill="#b07a45"/><circle cx="16" cy="25" r="1.3" fill="#fff"/><circle cx="21" cy="23" r="1.3" fill="#fff"/><circle cx="25" cy="26" r="1.3" fill="#fff"/><path d="M31 25 L35 15" stroke="#b07a45" stroke-width="5" stroke-linecap="round"/><ellipse cx="37" cy="13" rx="4.5" ry="3.6" fill="#b07a45"/><circle cx="41" cy="14" r="1.3" fill="#3a2a1a"/><circle cx="37" cy="12" r="1" fill="#222"/><path d="M35 10 L32 3 M33 6 L29 5 M38 10 L41 3 M40 6 L44 4" stroke="#6b4a2a" stroke-width="1.8" stroke-linecap="round"/>',
  ),
  fir: svg(
    '<rect x="21.5" y="36" width="5" height="9" fill="#6b4a2a"/><path d="M24 3 L36 18 H31 L40 29 H34 L43 39 H5 L14 29 H8 L17 18 H12Z" fill="#2f7a4a"/><path d="M24 3 L29 9 L26 9 L24 7 L22 9 L19 9Z M17 18 L21 18 L19 21Z M31 18 L27 18 L29 21Z M14 29 L19 29 L16 32Z M34 29 L29 29 L32 32Z" fill="#fff"/><path d="M5 39 H43 L41 42 H7Z" fill="#fff"/>',
  ),
  lighthouse: svg(
    '<path d="M2 40 q6 -3 11 0 t11 0 t11 0 t11 0 V46 H2Z" fill="#2f8fd4"/><path d="M17 40 L19.5 14 H28.5 L31 40Z" fill="#fff"/><path d="M18.1 30 L18.9 22 H29.1 L29.9 30Z M17.3 38.5 L17.7 35 H30.3 L30.7 38.5Z" fill="#d8342b"/><rect x="18" y="8" width="12" height="6" rx="1" fill="#2b2f36"/><rect x="20" y="9" width="8" height="4" fill="#ffe08a"/><path d="M18 8 L24 3 L30 8Z" fill="#d8342b"/><path d="M30 10 L46 5 V15Z M18 10 L2 5 V15Z" fill="#ffe08a" opacity="0.7"/>',
  ),
  boat: svg(
    '<path d="M2 38 q6 -3 11 0 t11 0 t11 0 t11 0 V46 H2Z" fill="#2f8fd4"/><path d="M8 32 H40 L35 39 H13Z" fill="#d8342b"/><path d="M8 32 H40 L39 34 H9Z" fill="#fff"/><path d="M24 31 V5" stroke="#7a5236" stroke-width="2"/><path d="M25 6 L39 29 H25Z" fill="#fff"/><path d="M23 9 L11 29 H23Z" fill="#ffd23f"/><path d="M24 5 l6 2 l-6 2Z" fill="#2e86de"/>',
  ),
  crab: svg(
    '<path d="M10 30 L4 34 M12 34 L7 40 M38 30 L44 34 M36 34 L41 40 M16 36 L13 42 M32 36 L35 42" stroke="#c0392b" stroke-width="3" stroke-linecap="round"/><ellipse cx="24" cy="30" rx="14" ry="9" fill="#e8453c"/><path d="M12 22 L8 12 M36 22 L40 12" stroke="#e8453c" stroke-width="3"/><path d="M8 12 q-5 -2 -4 -7 q4 2 6 5 q2 -5 6 -5 q0 5 -6 9Z M40 12 q5 -2 4 -7 q-4 2 -6 5 q-2 -5 -6 -5 q0 5 6 9Z" fill="#e8453c"/><path d="M20 22 V17 M28 22 V17" stroke="#c0392b" stroke-width="2"/><circle cx="20" cy="16" r="2.5" fill="#fff"/><circle cx="28" cy="16" r="2.5" fill="#fff"/><circle cx="20" cy="16" r="1.2" fill="#222"/><circle cx="28" cy="16" r="1.2" fill="#222"/><path d="M19 32 q5 4 10 0" stroke="#8a2a1f" stroke-width="2" fill="none" stroke-linecap="round"/>',
  ),
  seagull: svg(
    '<circle cx="38" cy="10" r="5" fill="#ffe08a"/><path d="M3 22 Q12 12 22 21 Q14 18 3 22Z" fill="#9aa3ad"/><path d="M45 22 Q36 12 26 21 Q34 18 45 22Z" fill="#9aa3ad"/><ellipse cx="24" cy="24" rx="9" ry="5" fill="#fff" stroke="#c9d1d9" stroke-width="1"/><circle cx="31" cy="21" r="4" fill="#fff" stroke="#c9d1d9" stroke-width="1"/><path d="M34 21 l6 1.5 l-6 1.5Z" fill="#ffb21f"/><circle cx="31.5" cy="20" r="1" fill="#222"/><path d="M15 23 l-5 1 l5 2Z" fill="#9aa3ad"/><path d="M2 40 q6 -3 11 0 t11 0 t11 0 t11 0 V46 H2Z" fill="#2f8fd4"/>',
  ),
  house: svg(
    '<rect x="9" y="22" width="30" height="21" fill="#f2e6cf"/><path d="M4 24 L24 7 L44 24Z" fill="#d8342b"/><rect x="31" y="9" width="5" height="9" fill="#8a3b26"/><rect x="20" y="31" width="8" height="12" rx="1" fill="#7a4e32"/><circle cx="26" cy="37" r="0.9" fill="#ffd23f"/><g fill="#7fc4ff" stroke="#fff" stroke-width="1.2"><rect x="12" y="27" width="6" height="6"/><rect x="30" y="27" width="6" height="6"/></g><path d="M2 43 H46 V46 H2Z" fill="#5fae4a"/>',
  ),
  car: svg(
    '<path d="M5 32 V26 Q5 23 9 22 L15 21 L20 13 H33 L39 21 Q44 22 44 26 V32Z" fill="#e8453c"/><path d="M17.5 21 L21.5 15.5 H26 V21Z M28 21 V15.5 H32 L36 21Z" fill="#9fd3ff"/><rect x="4" y="29" width="41" height="4" rx="2" fill="#c0392b"/><circle cx="14" cy="34" r="5" fill="#2b2f36"/><circle cx="35" cy="34" r="5" fill="#2b2f36"/><circle cx="14" cy="34" r="2" fill="#c9ced6"/><circle cx="35" cy="34" r="2" fill="#c9ced6"/><rect x="41" y="24" width="3.5" height="3" rx="1" fill="#fff6c8"/>',
  ),
  fireworks: svg(
    '<rect width="48" height="48" rx="10" fill="#1d2a5a"/><g stroke-linecap="round" stroke-width="2.6"><g stroke="#ffd23f"><path d="M16 16 L16 6 M16 16 L25 11 M16 16 L25 21 M16 16 L16 26 M16 16 L7 21 M16 16 L7 11"/></g><g stroke="#ff5aa8"><path d="M33 26 L33 17 M33 26 L41 22 M33 26 L41 31 M33 26 L33 35 M33 26 L25 31 M33 26 L25 22"/></g><g stroke="#7fe0ff"><path d="M14 38 l0 -4 M14 38 l3.5 2 M14 38 l-3.5 2"/></g></g><circle cx="16" cy="16" r="2" fill="#fff"/><circle cx="33" cy="26" r="2" fill="#fff"/>',
  ),
  crossing: svg(
    '<path d="M2 42 H46 V46 H2Z" fill="#6b7480"/><rect x="8" y="12" width="4" height="30" fill="#c9ced6"/><path d="M3 4 L17 16 M17 4 L3 16" stroke="#fff" stroke-width="5" stroke-linecap="round"/><path d="M3 4 L17 16 M17 4 L3 16" stroke="#d8342b" stroke-width="2.6" stroke-linecap="round"/><rect x="5" y="20" width="10" height="5" rx="2.5" fill="#2b2f36"/><circle cx="7.5" cy="22.5" r="2" fill="#ff3b30"/><circle cx="12.5" cy="22.5" r="2" fill="#5a1f1a"/><rect x="11" y="30" width="34" height="4" rx="2" fill="#fff"/><g fill="#d8342b"><rect x="16" y="30" width="5" height="4"/><rect x="26" y="30" width="5" height="4"/><rect x="36" y="30" width="5" height="4"/></g><circle cx="11" cy="32" r="3" fill="#2b2f36"/>',
  ),
  camel: svg(
    '<path d="M2 44 Q24 38 46 44 V46 H2Z" fill="#e1b874"/><rect x="11" y="30" width="3" height="13" rx="1.5" fill="#b07a45"/><rect x="16" y="31" width="3" height="12" rx="1.5" fill="#9a6a3c"/><rect x="27" y="30" width="3" height="13" rx="1.5" fill="#b07a45"/><rect x="32" y="31" width="3" height="12" rx="1.5" fill="#9a6a3c"/><path d="M8 32 Q7 22 14 22 Q16 12 21 20 Q25 12 29 20 Q34 21 35 27 L35 32Z" fill="#c8945a"/><path d="M34 28 L38 14" stroke="#c8945a" stroke-width="5" stroke-linecap="round"/><ellipse cx="41" cy="13" rx="5" ry="3.4" fill="#c8945a"/><circle cx="41" cy="11.5" r="1" fill="#222"/><path d="M8 26 q-3 3 -2 7" stroke="#9a6a3c" stroke-width="1.8" fill="none" stroke-linecap="round"/>',
  ),
  cactus: svg(
    '<path d="M2 44 Q24 38 46 44 V46 H2Z" fill="#e1b874"/><rect x="19" y="8" width="10" height="36" rx="5" fill="#3f8f45"/><path d="M19 28 H13 Q10 28 10 25 V16" stroke="#3f8f45" stroke-width="7" stroke-linecap="round" fill="none"/><path d="M29 22 H35 Q38 22 38 19 V12" stroke="#3f8f45" stroke-width="7" stroke-linecap="round" fill="none"/><path d="M24 10 V42 M22 14 h4 M22 24 h4 M22 34 h4" stroke="#2f6f35" stroke-width="1.2"/><circle cx="24" cy="8" r="3" fill="#ff5aa8"/>',
  ),
  pyramid: svg(
    '<circle cx="38" cy="10" r="6" fill="#ffd23f"/><path d="M2 42 L22 10 L42 42Z" fill="#e1b874"/><path d="M22 10 L42 42 H30Z" fill="#c89a55"/><path d="M8 33 H37 M13 25 H32 M17.5 18 H27" stroke="#b5874a" stroke-width="1.4"/><path d="M2 42 H46 V46 H2Z" fill="#e8c88c"/>',
  ),
  palm: svg(
    '<path d="M2 44 Q24 38 46 44 V46 H2Z" fill="#e1b874"/><path d="M24 42 Q22 26 26 14" stroke="#8a5a33" stroke-width="4.5" fill="none" stroke-linecap="round"/><path d="M22 34 h5 M22.5 28 h5 M23.5 22 h4" stroke="#6b4a2a" stroke-width="1.2"/><g fill="#3fae4a"><path d="M26 14 Q16 6 4 12 Q15 11 26 16Z"/><path d="M26 14 Q36 5 46 12 Q36 11 26 16Z"/><path d="M26 14 Q22 2 12 2 Q20 6 25 15Z"/><path d="M26 14 Q31 2 40 3 Q32 7 27 15Z"/><path d="M26 14 Q16 14 10 24 Q18 17 26 16Z"/><path d="M26 14 Q36 15 40 25 Q33 17 26 16Z"/></g><circle cx="25" cy="17" r="2.2" fill="#6b4a2a"/><circle cx="28" cy="17" r="2.2" fill="#6b4a2a"/>',
  ),
  monkey: svg(
    '<circle cx="9" cy="22" r="6" fill="#8a5a33"/><circle cx="39" cy="22" r="6" fill="#8a5a33"/><circle cx="9" cy="22" r="3.2" fill="#e8c39a"/><circle cx="39" cy="22" r="3.2" fill="#e8c39a"/><circle cx="24" cy="23" r="15" fill="#8a5a33"/><path d="M14 22 Q14 13 20 14 Q24 16 28 14 Q34 13 34 22 Q36 34 24 35 Q12 34 14 22Z" fill="#e8c39a"/><circle cx="19.5" cy="21" r="2" fill="#222"/><circle cx="28.5" cy="21" r="2" fill="#222"/><circle cx="20" cy="20.3" r="0.6" fill="#fff"/><circle cx="29" cy="20.3" r="0.6" fill="#fff"/><ellipse cx="22" cy="27" rx="0.9" ry="0.7" fill="#5b3a1f"/><ellipse cx="26" cy="27" rx="0.9" ry="0.7" fill="#5b3a1f"/><path d="M19 30 q5 4 10 0" stroke="#5b3a1f" stroke-width="1.8" fill="none" stroke-linecap="round"/>',
  ),
  parrot: svg(
    '<path d="M6 40 H42" stroke="#6b4a2a" stroke-width="3" stroke-linecap="round"/><path d="M22 38 Q14 46 10 47 Q16 42 18 36Z" fill="#2e86de"/><ellipse cx="23" cy="27" rx="8" ry="12" fill="#e8453c"/><path d="M19 22 Q10 30 16 40 Q20 34 24 28Z" fill="#2ea84f"/><path d="M19 30 Q14 36 18 41 Q21 36 23 32Z" fill="#ffd23f"/><circle cx="26" cy="13" r="7" fill="#e8453c"/><circle cx="25" cy="11" r="3" fill="#fff"/><circle cx="25.5" cy="11" r="1.3" fill="#222"/><path d="M31 10 Q37 12 33 19 Q31 15 29 15Z" fill="#3a3a3a"/><path d="M20 39 v2 M25 39 v2" stroke="#3a3a3a" stroke-width="1.8"/>',
  ),
  frog: svg(
    '<ellipse cx="24" cy="33" rx="16" ry="10" fill="#3fae4a"/><circle cx="15" cy="17" r="7" fill="#3fae4a"/><circle cx="33" cy="17" r="7" fill="#3fae4a"/><circle cx="15" cy="17" r="4" fill="#fff"/><circle cx="33" cy="17" r="4" fill="#fff"/><circle cx="15.5" cy="17.5" r="2" fill="#222"/><circle cx="32.5" cy="17.5" r="2" fill="#222"/><path d="M14 29 q10 7 20 0" stroke="#1f6b2a" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="17" cy="33" r="2" fill="#ff8aa8" opacity="0.7"/><circle cx="31" cy="33" r="2" fill="#ff8aa8" opacity="0.7"/><path d="M6 40 q-2 4 3 4 h6 M42 40 q2 4 -3 4 h-6" stroke="#2f8f3a" stroke-width="3" fill="none" stroke-linecap="round"/>',
  ),
  flower: svg(
    '<path d="M24 44 V24" stroke="#2f7a35" stroke-width="3"/><path d="M24 38 Q14 36 12 28 Q21 29 24 36Z M24 34 Q34 32 36 25 Q27 26 24 32Z" fill="#3fae4a"/><g fill="#ff5aa8"><circle cx="24" cy="10" r="6"/><circle cx="31.6" cy="15.5" r="6"/><circle cx="28.7" cy="24.5" r="6"/><circle cx="19.3" cy="24.5" r="6"/><circle cx="16.4" cy="15.5" r="6"/></g><circle cx="24" cy="18" r="5" fill="#ffd23f"/>',
  ),
  ship: svg(
    '<path d="M2 40 q6 -3 11 0 t11 0 t11 0 t11 0 V46 H2Z" fill="#2b6c9c"/><path d="M3 30 H45 L40 40 H8Z" fill="#23395b"/><path d="M3 30 H45 L44 32.5 H4Z" fill="#d8342b"/><rect x="10" y="22" width="22" height="8" fill="#fff"/><rect x="14" y="15" width="14" height="7" fill="#fff"/><g fill="#7fc4ff"><rect x="12" y="24.5" width="3" height="3"/><rect x="17" y="24.5" width="3" height="3"/><rect x="22" y="24.5" width="3" height="3"/><rect x="27" y="24.5" width="3" height="3"/><rect x="17" y="17" width="3" height="3"/><rect x="22" y="17" width="3" height="3"/></g><rect x="33" y="14" width="6" height="16" fill="#f39c12"/><rect x="33" y="14" width="6" height="3" fill="#2b2f36"/>',
  ),
  tug: svg(
    '<path d="M2 40 q6 -3 11 0 t11 0 t11 0 t11 0 V46 H2Z" fill="#2b6c9c"/><path d="M5 30 H43 Q42 40 32 40 H10 Q5 38 5 30Z" fill="#d8342b"/><path d="M5 30 H43 V32 H5Z" fill="#2b2f36"/><rect x="14" y="20" width="16" height="10" rx="1" fill="#fff"/><rect x="17" y="22.5" width="4" height="3.5" fill="#7fc4ff"/><rect x="23" y="22.5" width="4" height="3.5" fill="#7fc4ff"/><rect x="31" y="13" width="5" height="17" fill="#ffd23f"/><rect x="31" y="13" width="5" height="3" fill="#2b2f36"/><circle cx="9" cy="33" r="3" fill="none" stroke="#2b2f36" stroke-width="1.8"/><circle cx="39" cy="33" r="3" fill="none" stroke="#2b2f36" stroke-width="1.8"/><circle cx="36" cy="8" r="2.5" fill="#e6ebf2"/><circle cx="40" cy="4" r="3" fill="#e6ebf2"/>',
  ),
  crane: svg(
    '<path d="M2 42 H46 V46 H2Z" fill="#2b6c9c"/><path d="M8 42 V10 M16 42 V10 M8 18 L16 26 M16 18 L8 26 M8 30 L16 38 M16 30 L8 38" stroke="#f39c12" stroke-width="2.4"/><path d="M4 10 H44" stroke="#f39c12" stroke-width="4"/><path d="M8 10 L12 3 L16 10" stroke="#f39c12" stroke-width="2.4" fill="none"/><rect x="26" y="8" width="6" height="5" fill="#2b2f36"/><path d="M29 13 V24" stroke="#2b2f36" stroke-width="1.5"/><rect x="21" y="24" width="16" height="8" fill="#2e86de"/><path d="M24 24 V32 M28 24 V32 M32 24 V32" stroke="#1f5fa8" stroke-width="1"/>',
  ),
  container: svg(
    '<rect x="4" y="30" width="20" height="12" fill="#d8342b"/><rect x="24" y="30" width="20" height="12" fill="#2e86de"/><rect x="12" y="18" width="20" height="12" fill="#ffd23f"/><rect x="18" y="6" width="20" height="12" fill="#2ea84f"/><g stroke-width="1.2"><path d="M8 31 V41 M12 31 V41 M16 31 V41 M20 31 V41" stroke="#a8251c"/><path d="M28 31 V41 M32 31 V41 M36 31 V41 M40 31 V41" stroke="#1f5fa8"/><path d="M16 19 V29 M20 19 V29 M24 19 V29 M28 19 V29" stroke="#c9a015"/><path d="M22 7 V17 M26 7 V17 M30 7 V17 M34 7 V17" stroke="#1f7a35"/></g><path d="M2 42 H46 V46 H2Z" fill="#8e959d"/>',
  ),
  rainbow: svg(
    '<path d="M4 38 a20 20 0 0 1 40 0" stroke="#ff3b30" stroke-width="4.5" fill="none"/><path d="M8.5 38 a15.5 15.5 0 0 1 31 0" stroke="#ff9500" stroke-width="4.5" fill="none"/><path d="M13 38 a11 11 0 0 1 22 0" stroke="#ffcc00" stroke-width="4.5" fill="none"/><path d="M17.5 38 a6.5 6.5 0 0 1 13 0" stroke="#34c759" stroke-width="4.5" fill="none"/><g fill="#fff"><circle cx="7" cy="39" r="5"/><circle cx="12" cy="40" r="4"/><circle cx="41" cy="39" r="5"/><circle cx="36" cy="40" r="4"/></g>',
  ),
  umbrella: svg(
    '<g stroke="#7fc4ff" stroke-width="2.2" stroke-linecap="round"><path d="M6 6 l-2 5 M42 8 l-2 5 M38 2 l-2 5 M10 2 l-2 5"/></g><path d="M4 24 Q24 0 44 24 Q40 20 34 24 Q29 20 24 24 Q19 20 14 24 Q8 20 4 24Z" fill="#d8342b"/><path d="M14 24 Q16 10 24 6 Q20 14 24 24 Q28 14 24 6 Q32 10 34 24 Q29 20 24 24 Q19 20 14 24Z" fill="#ffd23f"/><path d="M24 24 V40 Q24 44 20 44 Q16 44 16 40" stroke="#3a3f46" stroke-width="2.6" fill="none" stroke-linecap="round"/>',
  ),
  cloud: svg(
    '<g fill="#e6ebf2"><circle cx="15" cy="24" r="9"/><circle cx="26" cy="18" r="11"/><circle cx="36" cy="25" r="8"/><rect x="10" y="24" width="30" height="9" rx="4.5"/></g><circle cx="21" cy="24" r="1.4" fill="#3a3f46"/><circle cx="30" cy="24" r="1.4" fill="#3a3f46"/><path d="M23 28 q2.5 2 5 0" stroke="#3a3f46" stroke-width="1.5" fill="none" stroke-linecap="round"/><g stroke="#4aa3ff" stroke-width="2.4" stroke-linecap="round"><path d="M15 37 l-2 5 M25 37 l-2 5 M35 37 l-2 5"/></g>',
  ),
  balloon: svg(
    '<path d="M24 4 Q38 4 38 18 Q38 27 28 32 H20 Q10 27 10 18 Q10 4 24 4Z" fill="#e8453c"/><path d="M24 4 Q30 10 29 32 H19 Q18 10 24 4Z" fill="#ffd23f"/><path d="M24 4 Q26 12 25.5 32 H22.5 Q22 12 24 4Z" fill="#2e86de"/><path d="M20 32 L21 37 M28 32 L27 37" stroke="#6b4a2a" stroke-width="1.2"/><rect x="19.5" y="37" width="9" height="6" rx="1" fill="#a0673b"/>',
  ),
  // The seek-and-find things.
  tractor: svg(
    '<path d="M2 43 H46 V46 H2Z" fill="#6b4a2a"/><rect x="6" y="22" width="24" height="10" rx="2" fill="#2ea84f"/><path d="M22 22 V10 H34 L36 22Z" fill="#2ea84f"/><path d="M24 12 H32 L33.5 20 H24Z" fill="#9fd3ff"/><rect x="9" y="14" width="2.5" height="9" fill="#3a3f46"/><circle cx="32" cy="34" r="9" fill="#2b2f36"/><circle cx="32" cy="34" r="4" fill="#ffd23f"/><circle cx="11" cy="37" r="6" fill="#2b2f36"/><circle cx="11" cy="37" r="2.5" fill="#ffd23f"/><rect x="36" y="22" width="6" height="5" rx="1" fill="#2ea84f"/>',
  ),
  eagle: svg(
    '<path d="M24 20 Q12 6 2 12 Q10 14 12 20 Q16 18 24 24Z M24 20 Q36 6 46 12 Q38 14 36 20 Q32 18 24 24Z" fill="#7a4a28"/><path d="M6 13 Q10 15 12 20 M42 13 Q38 15 36 20" stroke="#5b3a1f" stroke-width="1.4" fill="none"/><ellipse cx="24" cy="27" rx="5.5" ry="9" fill="#6b3f22"/><circle cx="24" cy="17" r="4.6" fill="#fff"/><path d="M24.5 18 L29 19.5 L25 21Z" fill="#ffb21f"/><circle cx="25" cy="16.5" r="1" fill="#222"/><path d="M20 35 L24 41 L28 35Z" fill="#fff"/>',
  ),
  dolphin: svg(
    '<path d="M2 38 q6 -3 11 0 t11 0 t11 0 t11 0 V46 H2Z" fill="#2f8fd4"/><path d="M8 36 Q12 14 32 12 Q40 12 44 16 Q40 18 38 18 Q36 26 26 30 Q18 33 14 40 Q12 34 8 36Z" fill="#5a9fd6"/><path d="M14 38 Q20 30 30 26" stroke="#d6ecff" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M24 14 L22 6 L30 12Z" fill="#4a8fc6"/><circle cx="36" cy="16" r="1.3" fill="#222"/><path d="M6 40 L2 34 M8 40 L10 33" stroke="#4a8fc6" stroke-width="3" stroke-linecap="round"/><g fill="#bfe6ff"><circle cx="40" cy="30" r="1.6"/><circle cx="44" cy="26" r="1.2"/><circle cx="42" cy="34" r="1"/></g>',
  ),
  helicopter: svg(
    '<path d="M6 8 H42" stroke="#3a3f46" stroke-width="2.6" stroke-linecap="round"/><path d="M24 8 V13" stroke="#3a3f46" stroke-width="2.6"/><path d="M12 22 Q12 13 22 13 H28 Q36 13 36 22 Q36 30 26 30 H18 Q12 30 12 22Z" fill="#e8453c"/><path d="M27 15 Q34 15 34 22 H27Z" fill="#9fd3ff"/><path d="M12 21 L2 18 V24 L12 24Z" fill="#e8453c"/><path d="M2 15 V27" stroke="#3a3f46" stroke-width="2"/><path d="M16 30 L14 36 M30 30 L32 36 M10 37 H36" stroke="#3a3f46" stroke-width="2.4" stroke-linecap="round"/><circle cx="20" cy="20" r="2" fill="#fff"/>',
  ),
  jeep: svg(
    '<path d="M2 43 Q24 37 46 43 V46 H2Z" fill="#e1b874"/><path d="M5 34 V25 H14 L18 16 H32 V25 H42 Q44 25 44 28 V34Z" fill="#c8945a"/><path d="M19.5 18 H30 V24 H17Z" fill="#9fd3ff"/><rect x="34" y="20" width="6" height="5" rx="1" fill="#3a3f46"/><path d="M14 16 V12 H32" stroke="#3a3f46" stroke-width="2" fill="none"/><circle cx="13" cy="35" r="5.5" fill="#2b2f36"/><circle cx="35" cy="35" r="5.5" fill="#2b2f36"/><circle cx="13" cy="35" r="2" fill="#c9ced6"/><circle cx="35" cy="35" r="2" fill="#c9ced6"/><rect x="2" y="24" width="4" height="9" rx="1.5" fill="#3a3f46"/>',
  ),
  elephant: svg(
    '<ellipse cx="22" cy="26" rx="15" ry="11" fill="#9aa3ad"/><rect x="10" y="30" width="6" height="12" rx="2.5" fill="#8a929c"/><rect x="26" y="30" width="6" height="12" rx="2.5" fill="#8a929c"/><circle cx="36" cy="20" r="9" fill="#9aa3ad"/><path d="M28 14 Q20 12 22 24 Q26 28 30 24Z" fill="#b5bec8"/><path d="M42 24 Q46 34 40 40 Q38 41 38 38 Q42 33 38 26Z" fill="#9aa3ad"/><circle cx="38" cy="18" r="1.3" fill="#222"/><path d="M40 24 L44 26" stroke="#fff" stroke-width="2" stroke-linecap="round"/><path d="M7 24 Q3 28 5 33" stroke="#8a929c" stroke-width="2" fill="none" stroke-linecap="round"/>',
  ),
  seaplane: svg(
    '<path d="M2 42 q6 -3 11 0 t11 0 t11 0 t11 0 V46 H2Z" fill="#2b6c9c"/><path d="M6 22 Q6 18 12 18 H36 Q42 18 44 22 Q42 26 36 26 H12 Q6 26 6 22Z" fill="#fff"/><path d="M34 19 Q39 19 41 22 H34Z" fill="#9fd3ff"/><path d="M18 21 H30 L28 9 H22Z" fill="#ffd23f"/><path d="M18 23 H30 L28 33 H22Z" fill="#f0b800"/><path d="M6 20 L3 12 H8 L11 19Z" fill="#ffd23f"/><path d="M14 26 V32 M32 26 V32" stroke="#3a3f46" stroke-width="2"/><path d="M8 33 H38 Q38 36 34 36 H11Q8 36 8 33Z" fill="#e8453c"/><path d="M44 19 V25" stroke="#3a3f46" stroke-width="2.4"/>',
  ),
  butterfly: svg(
    '<path d="M24 22 Q14 4 6 10 Q2 18 12 22 Q4 28 10 36 Q18 38 24 26Z" fill="#ff5aa8"/><path d="M24 22 Q34 4 42 10 Q46 18 36 22 Q44 28 38 36 Q30 38 24 26Z" fill="#ffd23f"/><g fill="#fff"><circle cx="12" cy="14" r="2.4"/><circle cx="36" cy="14" r="2.4"/><circle cx="13" cy="30" r="1.8"/><circle cx="35" cy="30" r="1.8"/></g><ellipse cx="24" cy="24" rx="2.2" ry="9" fill="#3a3f46"/><path d="M23 16 Q20 9 17 8 M25 16 Q28 9 31 8" stroke="#3a3f46" stroke-width="1.5" fill="none" stroke-linecap="round"/>',
  ),
  // The Christmas page: the toys that jump out of presents, and the polar bear to spot.
  teddy: svg(
    '<circle cx="17" cy="42" r="4.2" fill="#b07a45"/><circle cx="31" cy="42" r="4.2" fill="#b07a45"/><circle cx="24" cy="31" r="11" fill="#b07a45"/><circle cx="24" cy="32" r="6.5" fill="#e0b48a"/><circle cx="12.5" cy="29" r="4" fill="#b07a45"/><circle cx="35.5" cy="29" r="4" fill="#b07a45"/><circle cx="15.5" cy="8.5" r="4" fill="#b07a45"/><circle cx="32.5" cy="8.5" r="4" fill="#b07a45"/><circle cx="15.5" cy="8.5" r="2" fill="#e0b48a"/><circle cx="32.5" cy="8.5" r="2" fill="#e0b48a"/><circle cx="24" cy="15" r="9" fill="#b07a45"/><ellipse cx="24" cy="18.5" rx="4.2" ry="3.2" fill="#e0b48a"/><circle cx="24" cy="17.3" r="1.4" fill="#2b1d14"/><circle cx="20.3" cy="13" r="1.3" fill="#222"/><circle cx="27.7" cy="13" r="1.3" fill="#222"/><path d="M18.5 22.5 L24 25 L29.5 22.5 L28.5 27 L24 25.6 L19.5 27Z" fill="#d8342b"/>',
  ),
  ball: svg(
    '<circle cx="24" cy="25" r="17" fill="#d8342b"/><path d="M7.4 21.5 Q24 29 40.6 21.5 L41 28 Q24 36 7 28Z" fill="#fff"/><path d="M20.5 8.4 Q14 25 20.5 41.6 L27.5 41.6 Q21 25 27.5 8.4Z" fill="#2e86de"/><ellipse cx="16.5" cy="15.5" rx="4.5" ry="2.6" fill="#fff" opacity="0.55" transform="rotate(-35 16.5 15.5)"/>',
  ),
  toyTrain: svg(
    '<circle cx="11" cy="9" r="3.2" fill="#fff" opacity="0.85"/><circle cx="16" cy="5" r="2.2" fill="#fff" opacity="0.7"/><rect x="11" y="15" width="5" height="9" fill="#22262d"/><rect x="6" y="23" width="24" height="12" rx="2" fill="#d8342b"/><rect x="26" y="14" width="13" height="21" rx="2" fill="#2e86de"/><rect x="28.5" y="17.5" width="8" height="6.5" rx="1" fill="#bfe6ff"/><rect x="24" y="11.5" width="17" height="3.5" rx="1" fill="#ffd23f"/><path d="M4 33 L8 30 V36Z" fill="#ffd23f"/><circle cx="13" cy="38" r="4.3" fill="#ffd23f" stroke="#22262d" stroke-width="1.6"/><circle cx="23.5" cy="38" r="4.3" fill="#ffd23f" stroke="#22262d" stroke-width="1.6"/><circle cx="34" cy="38" r="4.3" fill="#ffd23f" stroke="#22262d" stroke-width="1.6"/>',
  ),
  jackInBox: svg(
    '<rect x="10" y="31" width="28" height="14" fill="#2e86de"/><rect x="9" y="29" width="30" height="4" fill="#ffd23f"/><path d="M38 29 L44 17 L46.5 18.5 L41 30Z" fill="#2e86de"/><path d="M24 29 l-5 -2.5 l10 -2.5 l-10 -2.5 l10 -2.5 l-5 -2" stroke="#9aa3ad" stroke-width="2.2" fill="none" stroke-linejoin="round"/><circle cx="17.5" cy="15" r="3" fill="#ff8a1f"/><circle cx="30.5" cy="15" r="3" fill="#ff8a1f"/><circle cx="24" cy="13" r="7" fill="#f1c6a5"/><path d="M16.5 9 L24 -1 L31.5 9Z" fill="#ffd23f"/><circle cx="24" cy="-0.5" r="1.8" fill="#d8342b"/><circle cx="24" cy="14" r="1.8" fill="#d8342b"/><circle cx="21" cy="11.3" r="1.1" fill="#222"/><circle cx="27" cy="11.3" r="1.1" fill="#222"/><path d="M20.5 16.8 Q24 19.5 27.5 16.8" stroke="#22262d" stroke-width="1.2" fill="none"/>',
  ),
  polarBear: svg(
    '<rect x="11" y="33" width="5" height="10" rx="2.2" fill="#f4f1ea" stroke="#c9d6e3" stroke-width="1"/><rect x="27" y="33" width="5" height="10" rx="2.2" fill="#f4f1ea" stroke="#c9d6e3" stroke-width="1"/><ellipse cx="21" cy="29" rx="15" ry="10" fill="#f4f1ea" stroke="#c9d6e3" stroke-width="1.2"/><circle cx="32" cy="16" r="2.4" fill="#f4f1ea" stroke="#c9d6e3" stroke-width="1"/><circle cx="36" cy="21" r="7.5" fill="#f4f1ea" stroke="#c9d6e3" stroke-width="1.2"/><ellipse cx="42" cy="23.5" rx="4.2" ry="3.1" fill="#f4f1ea" stroke="#c9d6e3" stroke-width="1"/><circle cx="45.4" cy="23" r="1.5" fill="#222"/><circle cx="38" cy="18.5" r="1.2" fill="#222"/><path d="M29 24.5 Q35 30 42 27 L43 30.5 Q35 35 28.5 28Z" fill="#d8342b"/><path d="M31 28 L27.5 38 L31 39 L34 29Z" fill="#d8342b"/><path d="M29 32 L32.5 33 M28 35 L31.5 36" stroke="#fff" stroke-width="1.4"/><path d="M29.5 16.5 Q34.5 7 42 14 Z" fill="#1f8a4c"/><circle cx="36" cy="9.5" r="2.2" fill="#fff"/>',
  ),
};

/** A reindeer from the Christmas world, for a friend's badge (it is not a sticker). */
export const REINDEER_ART = svg(
  '<rect x="13" y="30" width="3" height="12" rx="1.5" fill="#7a4a28"/><rect x="27" y="30" width="3" height="12" rx="1.5" fill="#7a4a28"/><ellipse cx="21" cy="27" rx="12" ry="7" fill="#9a6a3e"/><ellipse cx="29" cy="27" rx="4" ry="5" fill="#f2e6d0"/><path d="M30 24 L34 15" stroke="#9a6a3e" stroke-width="5" stroke-linecap="round"/><ellipse cx="37" cy="13.5" rx="5" ry="3.8" fill="#9a6a3e"/><circle cx="41.6" cy="14.4" r="1.6" fill="#2b1d14"/><circle cx="37" cy="12" r="1.1" fill="#222"/><path d="M34 10 L30 2 M32 5.5 L27.5 5 M38 10 L42 2 M40.5 5.5 L45.5 4" stroke="#d9c49a" stroke-width="1.9" stroke-linecap="round"/><path d="M27 21 Q33 26 38 20" stroke="#d8342b" stroke-width="2.2" fill="none"/><circle cx="32.5" cy="24" r="1.6" fill="#ffd23f"/>',
);
