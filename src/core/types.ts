export const ALL_WORLDS = [
  'meadow',
  'mountains',
  'sea',
  'city',
  'desert',
  'jungle',
  'harbor',
  'rainbow',
  'christmas',
] as const;
export type WorldId = (typeof ALL_WORLDS)[number];

export const isWorldId = (v: unknown): v is WorldId =>
  typeof v === 'string' && (ALL_WORLDS as readonly string[]).includes(v);

/**
 * Shape of a track piece. Every piece starts and ends at ground level so any
 * piece can follow any other one. A `crossing` piece is a long flat stretch
 * with a level crossing in it; a `scenic` one is the big moment of its world
 * (see scenic.ts), shaped by the world.
 */
export type PieceKind =
  'plain' | 'hills' | 'bridge' | 'viaduct' | 'tunnel' | 'station' | 'depot' | 'crossing' | 'scenic';
