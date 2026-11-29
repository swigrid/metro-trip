export type SessionState = 'playing' | 'homeward' | 'asleep';

/** Play-time limit: after it runs out the metro heads to the depot and goes to sleep. */
export class PlaySession {
  elapsed = 0;
  state: SessionState = 'playing';

  /** Minutes of play; 0 means no limit. */
  constructor(public limitMinutes: number) {}

  get remaining(): number {
    if (this.limitMinutes <= 0) return Infinity;
    return Math.max(0, this.limitMinutes * 60 - this.elapsed);
  }

  /** Returns true exactly once, when the train should start heading home. */
  update(dt: number): boolean {
    if (this.state !== 'playing') return false;
    this.elapsed += dt;
    if (this.limitMinutes > 0 && this.elapsed >= this.limitMinutes * 60) {
      this.state = 'homeward';
      return true;
    }
    return false;
  }

  setLimit(minutes: number): void {
    this.limitMinutes = minutes;
  }

  sleep(): void {
    this.state = 'asleep';
  }

  restart(): void {
    this.elapsed = 0;
    this.state = 'playing';
  }
}
