/**
 * The developer panel and fault injection. Both constants are replaced when the app is
 * bundled, so an ordinary release build does not contain the ./dev folder at all.
 */
export const devTools: typeof import('./dev') | null =
  __DEV__ || process.env.EXPO_PUBLIC_WHISTLE_DEV_TOOLS === '1' ? require('./dev') : null;
