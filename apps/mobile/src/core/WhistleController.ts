import type { WhistleAdapter, WhistleSound } from '../adapters/types';
import type { Clock } from './clock';
import { Store } from './Store';

/** Where the button is. A whistle ends with the page it belongs to. */
export type WhistlePlace = 'help' | 'alert' | 'try';

export type WhistleState = {
  sounding: { place: WhistlePlace; sound: WhistleSound } | null;
  /** `quiet`: it sounds, but the phone is turned down. `failed`: nothing can be heard. */
  problem: { place: WhistlePlace; kind: 'quiet' | 'failed' } | null;
};

/** One round of the sound files, with the pause after it. */
export const ROUND_MS = 1_900;
/** Whoever needs help is heard until they stop it. An answer is short, so that it does not cover the call. */
export const rounds: Record<WhistlePlace, number> = { help: 0, alert: 3, try: 1 };
const QUIET_BELOW = 0.5;

type Deps = { clock: Clock; whistle: WhistleAdapter };

/** The whistle that a person blows by hand. It needs no network, and nobody is told through it. */
export class WhistleController extends Store<WhistleState> {
  private cancelEnd: (() => void) | null = null;

  constructor(private readonly deps: Deps) {
    super({ sounding: null, problem: null });
  }

  start(): void {}

  dispose(): void {
    this.stop();
    this.forgetListeners();
  }

  /** iOS would cut the sound off anyway. This way the button tells the truth on return. */
  setForeground(foreground: boolean): void {
    if (!foreground) this.stop();
  }

  async blow(place: WhistlePlace, sound: WhistleSound = place === 'alert' ? 'answer' : 'call'): Promise<void> {
    this.cancelEnd?.();
    const sounding = { place, sound };
    this.set({ sounding, problem: null });
    const count = rounds[place];
    this.cancelEnd = count === 0 ? null : this.deps.clock.after(count * ROUND_MS, () => this.stop());
    let volume: number | null = null;
    try {
      volume = await this.deps.whistle.play(sound, count);
    } catch {
      // Said on the screen below.
    }
    if (this.getState().sounding !== sounding) return;
    if (volume === null) {
      this.cancelEnd?.();
      this.set({ sounding: null, problem: { place, kind: 'failed' } });
    } else if (volume < QUIET_BELOW) {
      this.set({ sounding, problem: { place, kind: 'quiet' } });
    }
  }

  stop(): void {
    const { sounding, problem } = this.getState();
    this.cancelEnd?.();
    this.cancelEnd = null;
    if (sounding) void this.deps.whistle.stop().catch(() => undefined);
    if (sounding || problem) this.set({ sounding: null, problem: null });
  }

  /** Ends the whistle of a page that is gone. */
  leave(place: WhistlePlace): void {
    const { sounding, problem } = this.getState();
    if (sounding?.place === place || problem?.place === place) this.stop();
  }
}
