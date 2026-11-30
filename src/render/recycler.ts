import { Box3, Frustum, Matrix4, Vector3, type Camera } from 'three';

/**
 * Track the train has left (the junction it crossed, the branch it did not
 * take, pieces far behind) does not vanish when the route forgets it. It stays
 * where it is until it is well behind the train *and* out of the picture,
 * and only then is it disposed, like ordinary recycling of track pieces.
 */

/** Something left behind that waits to be disposed. */
export interface Leftover {
  /** World-space bounds of everything it draws. */
  bounds: Box3;
  /**
   * Route distance it belongs to: the junction for a switch or a branch that
   * was not taken, the end of a piece the train has left.
   */
  s: number;
  dispose(): void;
}

/** A leftover must be at least this far behind the last car before it may go (metres). */
export const BEHIND_M = 60;
/** Never keep more than this many leftovers, even in sight (the oldest goes first). */
export const MAX_LEFTOVERS = 8;

const projView = new Matrix4();
const frustum = new Frustum();
const camPos = new Vector3();

/** True when nothing of `bounds` can be seen: outside the camera's view, or entirely lost in the fog. */
export function outOfSight(bounds: Box3, camera: Camera, fogFar: number): boolean {
  camera.updateMatrixWorld();
  projView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  frustum.setFromProjectionMatrix(projView);
  if (!frustum.intersectsBox(bounds)) return true;
  return bounds.distanceToPoint(camera.getWorldPosition(camPos)) > fogFar;
}

/** May a leftover at route distance `s` go now? Only far behind the train and out of sight. */
export function mayRecycle(
  item: Pick<Leftover, 'bounds' | 's'>,
  sTail: number,
  camera: Camera,
  fogFar: number,
): boolean {
  return item.s < sTail - BEHIND_M && outOfSight(item.bounds, camera, fogFar);
}

export class Recycler<T extends Leftover = Leftover> {
  readonly items: T[] = [];

  /** Keep `item` until it is behind the train and out of sight. */
  retire(item: T): void {
    this.items.push(item);
  }

  /**
   * Dispose what can no longer be seen. `sTail` is the route distance of the
   * last car. Returns the disposed items.
   */
  update(sTail: number, camera: Camera, fogFar: number): T[] {
    const gone: T[] = [];
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i]!;
      if (mayRecycle(it, sTail, camera, fogFar)) gone.push(...this.items.splice(i, 1));
    }
    // A hard cap, should something stay in the picture for very long.
    while (this.items.length > MAX_LEFTOVERS) {
      let oldest = 0;
      for (let i = 1; i < this.items.length; i++) if (this.items[i]!.s < this.items[oldest]!.s) oldest = i;
      gone.push(...this.items.splice(oldest, 1));
    }
    for (const it of gone) it.dispose();
    return gone;
  }

  /** Dispose everything now (a new day). */
  clear(): void {
    for (const it of this.items.splice(0)) it.dispose();
  }
}

/** Bounds of an object and everything in it, in world space. */
export function boundsOf(obj: Parameters<Box3['setFromObject']>[0], out = new Box3()): Box3 {
  obj.updateMatrixWorld(true);
  return out.setFromObject(obj);
}
