import { getLocales } from 'expo-localization';
import { createContext, useContext } from 'react';
import { en } from './en';
import { zh, type Strings } from './zh';

export type Locale = 'zh' | 'en';
export const strings: Record<Locale, Strings> = { zh, en };

export const deviceLocale = (): Locale => (getLocales()[0]?.languageCode === 'zh' ? 'zh' : 'en');

const StringsContext = createContext<Strings>(en);
export const StringsProvider = StringsContext.Provider;
export const useStrings = () => useContext(StringsContext);
