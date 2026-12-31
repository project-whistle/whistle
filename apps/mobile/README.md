# Whistle app (prototype)

One React Native + TypeScript codebase for iOS and Android, built with Expo.

**This is a simulation.** It sends no notifications, never reads your location, records nothing,
makes no sound and contacts no server. It is not a replacement for 911. All people, positions and
PINs in the code and tests are invented.

## Run it

Needs Xcode with an iOS simulator, Node 22.13+ and CocoaPods.

```bash
cd apps/mobile
npm install
npm run ios
```

`ios/` and `android/` are generated from `app.config.ts`. Do not edit or commit them.
Android is kept in mind but has not been built or tested yet.

## Test it

```bash
npm run typecheck
npm test
npm run e2e   # needs Maestro and the app installed in a running simulator
```

The end-to-end flows use the developer panel, so the app must be a debug build or be built with
`EXPO_PUBLIC_WHISTLE_DEV_TOOLS=1`. Tap the banner at the top of the app to open the panel.
Without that variable, a release build leaves out the panel and the fault injection.
The panel can also let an invented person nearby, or a test friend, call for help.

## Add a language

No screen contains text of its own. Copy `src/i18n/en.ts`, translate it, then add it to `strings` in
`src/i18n/index.tsx` and to `supportedLocales` in `app.config.ts`. The type check reports anything
missing, and the picker lists the new language by itself.

## How it is put together

| Folder | What it holds |
|---|---|
| `src/ui` | Screens. They only draw state and pass on taps. |
| `src/core` | Calling for help, answering others, friends and settings, in plain TypeScript with an injected clock. |
| `src/api` | The app API (contract 0.1) and strict checks on every reply. |
| `src/mock` | A stand-in backend that runs inside the app. |
| `src/adapters` | Interfaces for what the phone provides. Only secure storage is real. |
| `src/dev` | Developer panel and fault injection. |
| `e2e` | Maestro flows shared by both platforms. |

One rule shapes the code: the app never claims more than it knows. An unconfirmed request is shown
as unconfirmed, and "responded" is never shown as "arrived".
