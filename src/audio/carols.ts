/*
 * Christmas melodies for the music box in the Christmas world. Only old
 * tunes in the public domain (19th century or traditional): Jingle Bells
 * (J. Pierpont, 1857), We Wish You a Merry Christmas (traditional English),
 * Deck the Halls (traditional Welsh) and O Christmas Tree (traditional
 * German, "O Tannenbaum"). The notes are written down here from the plain
 * tunes and played by our own synthesis (audio.ts): no recording, no
 * arrangement of anybody else.
 *
 * A melody is bars of notes, `name:beats` (C4 is middle C, `-` a rest), bars
 * split by `|`. A first bar shorter than the others is a pickup.
 */

export type CarolId = 'jingleBells' | 'weWish' | 'deckTheHalls' | 'christmasTree';

export interface Carol {
  /** Beats in a bar. */
  meter: number;
  /** Seconds per beat. */
  beat: number;
  bars: string;
}

export const CAROLS: Record<CarolId, Carol> = {
  // The chorus: "Jingle bells, jingle bells, jingle all the way..."
  jingleBells: {
    meter: 4,
    beat: 0.3,
    bars:
      'E4:1 E4:1 E4:2 | E4:1 E4:1 E4:2 | E4:1 G4:1 C4:1.5 D4:0.5 | E4:4 |' +
      ' F4:1 F4:1 F4:1.5 F4:0.5 | F4:1 E4:1 E4:1 E4:0.5 E4:0.5 | E4:1 D4:1 D4:1 E4:1 | D4:2 G4:2 |' +
      ' E4:1 E4:1 E4:2 | E4:1 E4:1 E4:2 | E4:1 G4:1 C4:1.5 D4:0.5 | E4:4 |' +
      ' F4:1 F4:1 F4:1.5 F4:0.5 | F4:1 E4:1 E4:1 E4:0.5 E4:0.5 | G4:1 G4:1 F4:1 D4:1 | C4:4',
  },
  // "We wish you a merry Christmas... and a happy New Year."
  weWish: {
    meter: 3,
    beat: 0.36,
    bars:
      'D4:1 | G4:1 G4:0.5 A4:0.5 G4:0.5 F#4:0.5 | E4:1 E4:1 E4:1 | A4:1 A4:0.5 B4:0.5 A4:0.5 G4:0.5 |' +
      ' F#4:1 D4:1 D4:1 | B4:1 B4:0.5 C5:0.5 B4:0.5 A4:0.5 | G4:1 E4:1 D4:0.5 D4:0.5 | E4:1 A4:1 F#4:1 | G4:3',
  },
  // "Deck the halls with boughs of holly, fa la la la la, la la la la."
  deckTheHalls: {
    meter: 4,
    beat: 0.3,
    bars:
      'G4:1.5 F4:0.5 E4:1 D4:1 | C4:1 D4:1 E4:1 C4:1 | D4:0.5 E4:0.5 F4:0.5 D4:0.5 E4:1.5 D4:0.5 | C4:1 B3:1 C4:2 |' +
      ' G4:1.5 F4:0.5 E4:1 D4:1 | C4:1 D4:1 E4:1 C4:1 | D4:0.5 E4:0.5 F4:0.5 D4:0.5 E4:1.5 D4:0.5 | C4:1 B3:1 C4:2 |' +
      ' D4:1.5 E4:0.5 F4:1 D4:1 | E4:1.5 F4:0.5 G4:1 D4:1 | E4:0.5 F#4:0.5 G4:1 A4:0.5 B4:0.5 C5:1 | B4:1 A4:1 G4:2 |' +
      ' G4:1.5 F4:0.5 E4:1 D4:1 | C4:1 D4:1 E4:1 C4:1 | A4:0.5 A4:0.5 A4:0.5 A4:0.5 G4:1.5 F4:0.5 | E4:1 D4:1 C4:2',
  },
  // "O Christmas tree, O Christmas tree, how lovely are thy branches" (twice).
  christmasTree: {
    meter: 3,
    beat: 0.42,
    bars:
      'D4:1 | G4:0.75 G4:0.25 G4:1.5 A4:0.5 | B4:0.75 B4:0.25 B4:1.5 B4:0.5 | A4:0.5 B4:0.5 C5:1 F#4:1 | A4:1 G4:1 D4:1 |' +
      ' G4:0.75 G4:0.25 G4:1.5 A4:0.5 | B4:0.75 B4:0.25 B4:1.5 B4:0.5 | A4:0.5 B4:0.5 C5:1 F#4:1 | A4:1 G4:2',
  },
};

export interface CarolNote {
  /** Frequency (Hz), or 0 for a rest. */
  freq: number;
  /** Start and length (seconds). */
  at: number;
  len: number;
}

const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Frequency of a note name like "F#4" (A4 = 440 Hz), or 0 for "-". */
export function noteFreq(name: string): number {
  if (name === '-') return 0;
  const m = /^([A-G])(#|b)?(\d)$/.exec(name);
  if (!m) throw new Error(`Bad note ${name}`);
  const semis = STEPS[m[1]!]! + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) + 1) * 12;
  return 440 * 2 ** ((semis - 69) / 12);
}

/** The bars of a melody as lists of [note, beats]. */
export function carolBars(c: Carol): [string, number][][] {
  return c.bars.split('|').map((bar) =>
    bar
      .trim()
      .split(/\s+/)
      .map((n) => {
        const [name, beats] = n.split(':');
        return [name!, Number(beats)] as [string, number];
      }),
  );
}

/** The notes of a melody in time, `shift` octaves up (a music box plays high). */
export function carolNotes(id: CarolId, shift = 1): CarolNote[] {
  const c = CAROLS[id];
  const out: CarolNote[] = [];
  let t = 0;
  for (const bar of carolBars(c))
    for (const [name, beats] of bar) {
      const len = beats * c.beat;
      const f = noteFreq(name);
      if (f) out.push({ freq: f * 2 ** shift, at: t, len });
      t += len;
    }
  return out;
}

/** How long a melody plays (seconds). */
export function carolLength(id: CarolId): number {
  const c = CAROLS[id];
  return carolBars(c).reduce((sum, bar) => sum + bar.reduce((a, [, b]) => a + b, 0), 0) * c.beat;
}

/** The carols the music box plays now and then in the Christmas world, in turn. */
export const MUSIC_BOX: readonly CarolId[] = ['weWish', 'deckTheHalls', 'christmasTree', 'jingleBells'];
