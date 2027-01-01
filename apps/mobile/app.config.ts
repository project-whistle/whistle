import type { ExpoConfig } from 'expo/config';

// Placeholder identifiers for the prototype. The released app will use others.
const id = 'dev.whistle.prototype';

/**
 * Development builds may talk to this computer over plain HTTP, for Metro and the local backend.
 * `WHISTLE_RELEASE=1 npx expo prebuild --clean` leaves that out.
 */
const localHttp = process.env.WHISTLE_RELEASE !== '1';

const config: ExpoConfig = {
  name: 'Whistle Dev',
  slug: 'whistle-prototype',
  // Opens the app from an invite, see src/core/inviteLink.ts.
  scheme: 'whistle-prototype',
  version: '0.1.0',
  orientation: 'default',
  icon: './assets/icon.png',
  userInterfaceStyle: 'dark',
  backgroundColor: '#17191D',
  ios: {
    bundleIdentifier: id,
    supportsTablet: true,
    infoPlist: {
      // Only for the whistle: it goes on while the phone is locked, until the person stops it.
      UIBackgroundModes: ['audio'],
      NSAppTransportSecurity: { NSAllowsArbitraryLoads: false, NSAllowsLocalNetworking: localHttp },
    },
  },
  android: {
    package: id,
    adaptiveIcon: { backgroundColor: '#17191D', foregroundImage: './assets/adaptive-icon.png' },
    // The app requests nothing in this prototype, so drop what templates add.
    blockedPermissions: [
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.VIBRATE',
    ],
  },
  plugins: [
    ['expo-localization', { supportedLocales: ['en', 'zh-Hans'] }],
    ['expo-secure-store', { faceIDPermission: false, configureAndroidBackup: true }],
  ],
};

export default config;
