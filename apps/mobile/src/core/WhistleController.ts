import type { WhistleAdapter, WhistleSound } from '../adapters/types';
import type { PinError } from './helpState';
import type { PinCheck } from './PinCheck';
import { Store } from './Store';

/** Where the button is. A whistle ends with the page it belongs to. */
export type WhistlePlace = 'help' | 'alert' | 'try';

export type WhistleState = {
  sounding: { place: WhistlePlace; sound: WhistleSound } | null;
  /**
   * `quiet` and `headphones`: it sounds, but people nearby hardly hear it. `failed`: nothing can be
   * heard.
   */
  problem: { place: WhistlePlace; kind: 'quiet' | 'headphones' | 'failed' } | null;
};

/** `close_call`: this phone does not know the PIN yet, and only closing the call can check it. */
export type StopError = PinError | 'close_call';

const QUIET_BELOW = 0.5;

/**
 * The whistle that a person turns on and off by hand. In between it repeats by itself, also while
 * the phone is locked. It needs no network, and nobody is told through it.
 */
export class WhistleController extends Store<WhistleState> {
  private readonly stopListening: () => void;

  constructor(
    private readonly whistle: WhistleAdapter,
    private readonly pin: PinCheck,
    private readonly askBackend: (pin: string) => Promise<StopError | null>,
  ) {
    super({ sounding: null, problem: null });
    // From the lock screen, or because a phone call came in.
    this.stopListening = whistle.onStopped(() => this.set({ sounding: null, problem: null }));
  }

  dispose(): void {
    this.stop();
    this.stopListening();
    this.forgetListeners();
  }

  /**
   * `title` is what the lock screen shows, next to a button that stops it. Whoever needs help gets
   * neither: stopping that whistle takes the PIN.
   */
  async blow(place: WhistlePlace, sound: WhistleSound, title: string): Promise<void> {
    const sounding = { place, sound };
    this.set({ sounding, problem: null });
    const heard = await this.whistle.play(sound, place === 'help' ? null : title).catch(() => null);
    if (this.getState().sounding !== sounding) return;
    if (!heard) this.set({ sounding: null, problem: { place, kind: 'failed' } });
    else if (heard.headphones) this.set({ sounding, problem: { place, kind: 'headphones' } });
    else if (heard.volume < QUIET_BELOW) this.set({ sounding, problem: { place, kind: 'quiet' } });
  }

  /** null means that the PIN was right and the whistle is off. The call goes on. */
  async stopWithPin(pin: string): Promise<StopError | null> {
    const checked = await this.pin.check(pin);
    const error = checked === 'no_record' ? await this.askBackend(pin) : checked;
    if (!error) this.leave('help');
    return error;
  }

  stop(): void {
    const { sounding, problem } = this.getState();
    if (sounding) void this.whistle.stop().catch(() => undefined);
    if (sounding || problem) this.set({ sounding: null, problem: null });
  }

  /** Ends the whistle of a page that is gone. */
  leave(place: WhistlePlace): void {
    const { sounding, problem } = this.getState();
    if (sounding?.place === place || problem?.place === place) this.stop();
  }
}
