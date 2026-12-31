import { createContext, useContext, useSyncExternalStore } from 'react';
import type { Store } from '../core/Store';
import type { Prefs } from '../prefs';
import type { Services } from '../core/buildServices';

type App = { services: Services; prefs: Prefs; onPrefs: (change: Partial<Prefs>) => void };

const AppContext = createContext<App | null>(null);
export const AppProvider = AppContext.Provider;

export function useApp(): App {
  const app = useContext(AppContext);
  if (!app) throw new Error('AppProvider is missing');
  return app;
}

export const useStore = <T>(store: Store<T>): T => useSyncExternalStore(store.subscribe, store.getState);
