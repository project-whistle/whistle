import type { KeyValueStore } from './adapters/types';
import { deviceLocale, type Locale } from './i18n';

export type Prefs = { locale: Locale; onboarded: boolean };

const KEY = 'prefs';

export async function loadPrefs(store: KeyValueStore): Promise<Prefs> {
  const fresh: Prefs = { locale: deviceLocale(), onboarded: false };
  try {
    const saved: unknown = JSON.parse((await store.get(KEY)) ?? '{}');
    return { ...fresh, ...(saved as Partial<Prefs>) };
  } catch {
    return fresh;
  }
}

export const savePrefs = (store: KeyValueStore, prefs: Prefs) => store.set(KEY, JSON.stringify(prefs));
export const clearPrefs = (store: KeyValueStore) => store.remove(KEY);
