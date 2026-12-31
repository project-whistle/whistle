import { getLocales } from 'expo-localization';
import { createContext, useContext } from 'react';
import { en } from './en';
import { zh, type Strings } from './zh';

/**
 * Every language the app speaks, in the order the picker lists them. To add one, translate a copy
 * of `en.ts` and add it here and to `supportedLocales` in `app.config.ts`.
 */
export const strings = { zh, en } satisfies Record<string, Strings>;

export type Locale = keyof typeof strings;
export const locales = Object.keys(strings) as Locale[];
export const isLocale = (value: unknown): value is Locale => locales.some((locale) => locale === value);

/** The first language in the phone's own order of preference that the app speaks. */
export const deviceLocale = (): Locale =>
  getLocales()
    .map((locale) => locale.languageCode)
    .find(isLocale) ?? 'en';

const StringsContext = createContext<Strings>(en);
export const StringsProvider = StringsContext.Provider;
export const useStrings = () => useContext(StringsContext);
