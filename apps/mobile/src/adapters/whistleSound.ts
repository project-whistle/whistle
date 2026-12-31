import { requireOptionalNativeModule } from 'expo';
import type { WhistleAdapter, WhistleSound } from './types';

type Native = {
  play(file: string, rounds: number): Promise<number>;
  stop(): Promise<void>;
};

/** Written in this repository, in modules/whistle-sound. iOS only so far. */
const native = requireOptionalNativeModule<Native>('WhistleSound');

const files: Record<WhistleSound, string> = { call: 'whistle_call', answer: 'whistle_answer' };

export const whistleSound: WhistleAdapter = {
  async play(sound, rounds) {
    if (!native) throw new Error('No whistle on this platform');
    return native.play(files[sound], rounds);
  },
  stop: async () => native?.stop(),
};
