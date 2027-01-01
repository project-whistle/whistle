import { requireOptionalNativeModule } from 'expo';
import type { SlowHash } from './types';

/** Written in this repository, in modules/slow-hash. iOS only so far. */
const native = requireOptionalNativeModule<{ derive: SlowHash }>('SlowHash');

export const slowHash: SlowHash = async (secret, salt) => {
  if (!native) throw new Error('No slow hash on this platform');
  return native.derive(secret, salt);
};
