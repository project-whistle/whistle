import type { KeyValueStore } from './adapters/types';
import { deviceLocale, isLocale, type Locale } from './i18n';

export type Prefs = { locale: Locale; onboarded: boolean };

const KEY = 'prefs';

export async function loadPrefs(store: KeyValueStore): Promise<Prefs> {
  const fresh: Prefs = { locale: deviceLocale(), onboarded: false };
  try {
    const saved = JSON.parse((await store.get(KEY)) ?? '{}') as Partial<Record<keyof Prefs, unknown>>;
    return {
      // A language that was dropped, or came from a newer version, must not break the app.
      locale: isLocale(saved.locale) ? saved.locale : fresh.locale,
      onboarded: saved.onboarded === true,
    };
  } catch {
    return fresh;
  }
}

export const savePrefs = (store: KeyValueStore, prefs: Prefs) => store.set(KEY, JSON.stringify(prefs));
export const clearPrefs = (store: KeyValueStore) => store.remove(KEY);
