/*
 * The parental gate: a task a grown-up can do and a small child cannot,
 * before anything that leaves the game or asks the device for a permission
 * (the microphone for station announcements, any link out). Apple asks for
 * one in the Kids category (App Review Guideline 1.3); the hidden corner of
 * the parent menu alone is a gesture, not a grown-up's task.
 *
 * The task: a two-digit number is written in words ("štyridsaťsedem") and
 * the grown-up taps its digits on a keypad. A child who cannot read has a
 * one in a hundred chance. Once solved, the gate stays open until the parent
 * menu closes.
 */
import { numberWords, type Lang } from './i18n';

/** A two-digit number for the task: 21..99, never a round one or two equal digits. */
export function gateNumber(rand: () => number = Math.random): number {
  for (;;) {
    const n = 21 + Math.floor(rand() * 79);
    if (n % 10 !== 0 && n % 11 !== 0) return n;
  }
}

export type GateKey = number | 'erase';

export class GateTask {
  readonly n: number;
  typed = '';
  /** The last two digits were wrong (shown until the next tap). */
  wrong = false;

  constructor(rand: () => number = Math.random) {
    this.n = gateNumber(rand);
  }

  words(l: Lang): string {
    return numberWords(this.n, l);
  }

  /** A tap on the keypad. Returns true once the number is right. */
  press(k: GateKey): boolean {
    this.wrong = false;
    if (k === 'erase') {
      this.typed = this.typed.slice(0, -1);
      return false;
    }
    this.typed += String(k);
    if (this.typed.length < 2) return false;
    if (Number(this.typed) === this.n) return true;
    this.typed = '';
    this.wrong = true;
    return false;
  }
}
