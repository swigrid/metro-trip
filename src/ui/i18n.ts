/*
 * The language of the parent's texts (the parent menu, its gate, the rare
 * message for a grown-up). The game itself has no words to read: the child
 * hears English words and sees only pictures. A device in Slovak or Czech
 * gets those languages, any other one English.
 */
export type Lang = 'sk' | 'cs' | 'en';

/** The first of the device's languages the game knows, else English. */
export function pickLang(langs: readonly string[]): Lang {
  for (const l of langs) {
    const base = l.toLowerCase().split(/[-_]/)[0];
    if (base === 'sk' || base === 'cs' || base === 'en') return base;
  }
  return 'en';
}

let current: Lang | null = null;

/** The language of this device (cached). */
export function lang(): Lang {
  if (!current) {
    const nav = typeof navigator !== 'undefined' ? navigator : null;
    const langs = nav ? (nav.languages?.length ? nav.languages : [nav.language ?? '']) : [];
    current = pickLang(langs.filter(Boolean));
  }
  return current;
}

/** Tests and debugging: force a language (null: the device's again). */
export function setLang(l: Lang | null): void {
  current = l;
}

/** Two-digit numbers in words, for the grown-up's task (21..99). */
const UNITS: Record<Lang, readonly string[]> = {
  sk: ['', 'jeden', 'dva', 'tri', 'štyri', 'päť', 'šesť', 'sedem', 'osem', 'deväť'],
  cs: ['', 'jedna', 'dva', 'tři', 'čtyři', 'pět', 'šest', 'sedm', 'osm', 'devět'],
  en: ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'],
};
const TENS: Record<Lang, readonly string[]> = {
  sk: [
    '',
    '',
    'dvadsať',
    'tridsať',
    'štyridsať',
    'päťdesiat',
    'šesťdesiat',
    'sedemdesiat',
    'osemdesiat',
    'deväťdesiat',
  ],
  cs: ['', '', 'dvacet', 'třicet', 'čtyřicet', 'padesát', 'šedesát', 'sedmdesát', 'osmdesát', 'devadesát'],
  en: ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'],
};

/** A number from 20 to 99 in words: "štyridsaťsedem", "čtyřicet sedm", "forty-seven". */
export function numberWords(n: number, l: Lang): string {
  if (!Number.isInteger(n) || n < 20 || n > 99) throw new RangeError(`no words for ${n}`);
  const t = TENS[l][Math.floor(n / 10)];
  const u = UNITS[l][n % 10];
  if (!u) return t;
  if (l === 'sk') return t + u;
  if (l === 'cs') return `${t} ${u}`;
  return `${t}-${u}`;
}
