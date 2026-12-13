/*
 * The film shot right after the train has turned into the Christmas express:
 * the camera runs along the whole train like in a film, then glides back to
 * the view the child had. The train never stops; the shot only moves the
 * camera (see Game.applyFilm).
 *
 * The whole shot at every change into the express, about 13 s:
 *  1. low at the rails ahead: the engine comes out of the cloud of sparks,
 *     its head lamp shining through the snow;
 *  2. slowly along its side: the big driving wheels and rods close up;
 *  3. past the cab, glowing from the firebox;
 *  4. along the lit windows of the coaches, passengers and elves waving;
 *  5. up high over the whole train under the northern lights, Santa's
 *     sleigh flying over and the engine whistling;
 *  6. back to the child's own view.
 * (The change back on the way out has no film.)
 */
import { Vector3 } from 'three';
import { smoothstep } from '../core/math';

/**
 * A camera spot: in the train's frame metres ahead of its front (negative:
 * behind), to the right and up; or, for the big moments of the worlds, in
 * the frame of the moment's piece of track (`Shot.eyeIn`, `Shot.lookIn`).
 */
export type Spot = readonly [number, number, number];

/**
 * Where a spot is measured from: `train` from the front of the train,
 * `mid` from its middle, `piece` along the piece of track the moment is on
 * (its own arc length, to the right, up from its formation).
 */
export type SpotFrame = 'train' | 'mid' | 'piece';

export interface Shot {
  /** When it starts (seconds into the film); it lasts until the next one. */
  t: number;
  eye: readonly [Spot, Spot];
  look: readonly [Spot, Spot];
  /** Frames of the eye and the aim (default: the train's). */
  eyeIn?: SpotFrame;
  lookIn?: SpotFrame;
  fov: number;
  /** Something to do as it starts (the game plays it). */
  cue?: FilmCue;
}

/**
 * What the game does as a shot starts: steam hisses, the sleigh comes, the
 * music swells... (the Christmas express); the word of a big moment, its
 * waterfall roaring, snow sliding off a gallery's roof... (the worlds).
 */
export type FilmCue =
  'bell' | 'hiss' | 'cab' | 'coaches' | 'high' | 'word' | 'roar' | 'avalanche' | 'storm' | 'foghorn';

/** A whole film: its shots and when the last one ends (the glide back comes after). */
export interface FilmScript {
  kind: 'xmas' | 'scenic';
  shots: readonly Shot[];
  end: number;
}

const FULL: readonly Shot[] = [
  {
    t: 0,
    eye: [
      [10, 1.1, 0.75],
      [14, 1.6, 0.9],
    ],
    look: [
      [-1, 0, 2.4],
      [-2, 0, 2.3],
    ],
    fov: 48,
    cue: 'bell',
  },
  {
    t: 2.6,
    eye: [
      [-0.3, 3.3, 1.0],
      [-5.2, 3.3, 1.1],
    ],
    look: [
      [1.6, 0.9, 0.95],
      [-3.4, 0.9, 1.0],
    ],
    fov: 52,
    cue: 'hiss',
  },
  {
    t: 5.2,
    eye: [
      [-2.5, 5.6, 3.4],
      [-7.5, 5.4, 3.3],
    ],
    look: [
      [-4.6, 0, 2.5],
      [-5.6, 0, 2.4],
    ],
    fov: 50,
    cue: 'cab',
  },
  {
    t: 6.8,
    eye: [
      [-9, 4.3, 2.5],
      [-40, 4.3, 2.6],
    ],
    look: [
      [-5.5, 1.2, 2.3],
      [-36.5, 1.2, 2.3],
    ],
    fov: 50,
    cue: 'coaches',
  },
  {
    t: 9.6,
    eye: [
      [-20, 10, 6],
      [-72, 30, 34],
    ],
    look: [
      [-10, 0, 2],
      [40, 0, 0],
    ],
    fov: 56,
    cue: 'high',
  },
];
const FULL_END = 12.9;

/** The film along the Christmas express. */
export const EXPRESS_FILM: FilmScript = { kind: 'xmas', shots: FULL, end: FULL_END };

/** Seconds of the glide back to the child's view at the end. */
export const FILM_BACK_S = 1.4;

/** How long the film along the express runs, the glide back included (seconds). */
export const FILM_S = FULL_END + FILM_BACK_S;

/** Where the camera is in the film now (world space), and how far it has glided back to the game's own. */
export interface FilmPose {
  eye: Vector3;
  look: Vector3;
  fov: number;
  /** 0 during the film, rising to 1 as it glides back to the game's camera. */
  back: number;
}

/** A point in `frame` (see `SpotFrame`): `a` metres along, `right` metres to the right, `up` high. */
export type TrackPoint = (a: number, right: number, up: number, out: Vector3, frame: SpotFrame) => Vector3;

export class Film {
  /** Seconds into the film (-1: none). */
  t = -1;
  /** Cues of shots that have started since the game last asked. */
  readonly cues: FilmCue[] = [];
  /** The film running (or the last one). */
  script: FilmScript = EXPRESS_FILM;
  private shot = -1;
  private readonly eye = new Vector3();
  private readonly look = new Vector3();
  private readonly a = new Vector3();
  private readonly b = new Vector3();

  get active(): boolean {
    return this.t >= 0;
  }

  /** Seconds left until the camera is the game's own again. */
  get left(): number {
    return this.active ? this.script.end + FILM_BACK_S - this.t : 0;
  }

  /** The film of a big moment (not the Christmas express's) is running. */
  get scenic(): boolean {
    return this.active && this.script.kind === 'scenic';
  }

  start(script: FilmScript = EXPRESS_FILM): void {
    this.script = script;
    this.t = 0;
    this.shot = -1;
    this.cues.length = 0;
  }

  stop(): void {
    this.t = -1;
  }

  /** Advance by `dt` and say where the camera is (null once the film is over). */
  update(dt: number, at: TrackPoint): FilmPose | null {
    if (this.t < 0) return null;
    this.t += dt;
    const shots = this.script.shots;
    const end = this.script.end;
    if (this.t >= end + FILM_BACK_S) {
      this.t = -1;
      return null;
    }
    const time = Math.min(this.t, end);
    let i = 0;
    while (i + 1 < shots.length && shots[i + 1]!.t <= time) i++;
    if (i !== this.shot) {
      this.shot = i;
      const cue = shots[i]!.cue;
      if (cue) this.cues.push(cue);
    }
    const s = shots[i]!;
    const until = i + 1 < shots.length ? shots[i + 1]!.t : end;
    const k = smoothstep(s.t, until, time);
    const lerp = (p: readonly [Spot, Spot], frame: SpotFrame, out: Vector3) => {
      const [p0, p1] = p;
      at(p0[0], p0[1], p0[2], this.a, frame);
      at(p1[0], p1[1], p1[2], this.b, frame);
      return out.lerpVectors(this.a, this.b, k);
    };
    lerp(s.eye, s.eyeIn ?? 'train', this.eye);
    lerp(s.look, s.lookIn ?? 'train', this.look);
    return {
      eye: this.eye,
      look: this.look,
      fov: s.fov,
      back: this.t > end ? smoothstep(end, end + FILM_BACK_S, this.t) : 0,
    };
  }
}
