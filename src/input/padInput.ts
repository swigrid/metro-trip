/*
 * The browser side of game controllers: finds the controller (Safari shows
 * one only after its first button press, also in an app started from the
 * home screen), reads it every frame and hands the game its actions. A
 * controller that goes away simply stops; touch works all the time.
 */
import { frameOf, padKind, PadReader, type PadAction, type PadFrame, type PadKind } from './gamepad';
import { KeyboardPad } from './keyboard';

interface RumblePad {
  vibrationActuator?: {
    playEffect?(type: string, params: Record<string, number>): Promise<unknown>;
  } | null;
}

export interface PadHandlers {
  /** A controller of this kind is in use now, or none (null). */
  connected(kind: PadKind | null): void;
  action(a: PadAction): void;
  /** Seconds the parent's gesture has been held (0 when released). */
  parentHold(seconds: number): void;
  /** The parent's gesture was held long enough. */
  parent(): void;
}

export class PadInput {
  private readonly reader = new PadReader();
  private index = -1;
  kind: PadKind | null = null;
  private lastHold = 0;
  private readonly keys = new KeyboardPad();

  constructor(private readonly h: PadHandlers) {
    window.addEventListener('gamepadconnected', () => this.poll(0));
    window.addEventListener('gamepaddisconnected', () => this.poll(0));
  }

  private pads(): (Gamepad | null)[] {
    try {
      return navigator.getGamepads ? [...navigator.getGamepads()] : [];
    } catch {
      return [];
    }
  }

  /** Read the controller (or the keyboard used as one); `dt` is real time since the last frame (seconds). */
  poll(dt: number): void {
    const pads = this.pads();
    let pad = this.index >= 0 ? pads[this.index] : null;
    if (!pad?.connected) {
      // The first connected controller, preferring one with the standard layout.
      pad =
        pads.find((p) => p?.connected && p.mapping === 'standard') ?? pads.find((p) => p?.connected) ?? null;
      this.index = pad ? pad.index : -1;
      if (pad) this.reader.reset();
    }
    // Without a controller, the keyboard stands in for one once a game key was pressed.
    const kind: PadKind | null = pad ? padKind(pad.id) : this.keys.active ? 'keyboard' : null;
    if (kind !== this.kind) {
      this.kind = kind;
      this.reader.reset();
      this.h.connected(kind);
    }
    const frame: PadFrame | null = pad ? frameOf(pad) : kind ? this.keys.frame() : null;
    if (!frame) {
      if (this.lastHold) this.h.parentHold((this.lastHold = 0));
      return;
    }
    for (const a of this.reader.read(frame, dt)) this.h.action(a);
    const hold = this.reader.parentHold;
    if (hold !== this.lastHold) this.h.parentHold((this.lastHold = hold));
    if (this.reader.takeParent()) this.h.parent();
  }

  /** A short rumble (horn, spark), where the browser supports it; otherwise nothing. */
  rumble(strong: number, weak: number, ms: number): void {
    const pad = (this.index >= 0 ? this.pads()[this.index] : null) as (Gamepad & RumblePad) | null;
    try {
      void pad?.vibrationActuator
        ?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })
        ?.catch(() => undefined);
    } catch {
      // No rumble here (Safari on iPad has none so far).
    }
  }
}
