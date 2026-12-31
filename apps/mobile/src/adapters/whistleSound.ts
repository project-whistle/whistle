import { requireOptionalNativeModule } from 'expo';
import type { WhistleAdapter } from './types';

type Native = {
  play(file: string, title: string | null): Promise<{ volume: number; headphones: boolean }>;
  stop(): Promise<void>;
  addListener(event: 'onStopped', listener: () => void): { remove(): void };
};

/** Written in this repository, in modules/whistle-sound. iOS only so far. */
const native = requireOptionalNativeModule<Native>('WhistleSound');

export const whistleSound: WhistleAdapter = {
  async play(sound, title) {
    if (!native) throw new Error('No whistle on this platform');
    return native.play(`whistle_${sound}`, title);
  },
  stop: async () => native?.stop(),
  onStopped(listener) {
    const subscription = native?.addListener('onStopped', listener);
    return () => subscription?.remove();
  },
};
