import * as SecureStore from 'expo-secure-store';
import type { KeyValueStore } from './types';

const options: SecureStore.SecureStoreOptions = {
  keychainService: 'whistle.prototype',
  // Readable after the first unlock, and never copied to another phone.
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

export const secureStore: KeyValueStore = {
  get: (key) => SecureStore.getItemAsync(key, options),
  set: (key, value) => SecureStore.setItemAsync(key, value, options),
  remove: (key) => SecureStore.deleteItemAsync(key, options),
};
