import { Object3D, Vector3, type Group } from 'three';
import { AVENUE_TRAFFIC, StreetTraffic, type Hidden, type Trip } from '../core/streetTraffic';
import type { CarFleet } from './cars';
import type { TapRegistry, Tappable } from './tappables';

const tmpP = new Vector3();

/**
 * The cars on one piece's avenue, as the child sees them: drawn by the
 * instanced car fleet, each with an invisible stand-in the child can tap (it
 * jumps and flashes its lights). See core/streetTraffic.ts for how they drive.
 */
export class StreetCars {
  readonly traffic: StreetTraffic;
  private readonly stands = new Map<number, Tappable>();

  constructor(
    trips: readonly Trip[],
    seed: number,
    private readonly taps: TapRegistry,
    private readonly parent: Group,
  ) {
    this.traffic = new StreetTraffic(trips, AVENUE_TRAFFIC, seed);
  }

  update(dt: number, hidden: Hidden): void {
    this.traffic.update(dt, hidden);
    const alive = new Set<number>();
    for (const c of this.traffic.cars) {
      alive.add(c.id);
      let tp = this.stands.get(c.id);
      if (!tp) {
        const o = new Object3D();
        this.parent.add(o);
        tp = this.taps.add(o, 'car', { radius: 1.8 });
        this.stands.set(c.id, tp);
      }
      tp.obj.position.x = c.x;
      tp.obj.position.z = c.z;
    }
    for (const [id, tp] of this.stands)
      if (!alive.has(id)) {
        this.taps.remove(tp);
        tp.obj.removeFromParent();
        this.stands.delete(id);
      }
  }

  drawCars(fleet: CarFleet, time: number): void {
    for (const c of this.traffic.cars) {
      const tp = this.stands.get(c.id);
      const o = tp?.obj;
      tmpP.set(c.x, (o?.position.y ?? 0) + 0.03, c.z);
      const flash = !!tp && tp.t > 0 ? (Math.floor(time * 10) % 2 ? 1.6 : 0.4) : 1;
      fleet.add(tmpP, c.heading, 0, o?.scale.x ?? 1, c.colour, c.v < 1.5, flash);
    }
  }

  dispose(): void {
    for (const tp of this.stands.values()) {
      this.taps.remove(tp);
      tp.obj.removeFromParent();
    }
    this.stands.clear();
  }
}
