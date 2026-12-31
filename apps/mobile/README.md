# Whistle app (prototype)

One React Native + TypeScript codebase for iOS and Android, built with Expo.

**This is a simulation.** It sends no notifications, never reads your location, records nothing,
makes no sound and contacts no server outside this computer. It is not a replacement for 911. All people, positions and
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

## Use the backend on this computer

The app normally uses a stand-in backend of its own. In a simulator it can also use the mock backend
from `server/`:

```bash
npm run backend -- <path to the server folder>
```

This starts the backend on 127.0.0.1:8786, fills it with invented people through the normal API and
hands out test tokens on 127.0.0.1:8787. Then open the developer panel in the app and choose
"On this computer". A real phone cannot reach these addresses, so it always uses the stand-in.

```bash
WHISTLE_SERVER_DIR=<path to the server folder> npm run test:contract
maestro test e2e-local   # while `npm run backend` is running
```

The contract tests run the app's own code against the real backend, on a port of their own.
Lost connections, timeouts, 503 and 429 are injected inside the app. The banner says so.

## Prepare a release build

`WHISTLE_RELEASE=1 npx expo prebuild --clean` also removes the permission for plain HTTP to this
computer, which only development needs. Nothing is released from this repository yet.

## Add a language

No screen contains text of its own. Copy `src/i18n/en.ts`, translate it, then add it to `strings` in
`src/i18n/index.tsx` and to `supportedLocales` in `app.config.ts`. The type check reports anything
missing, and the picker lists the new language by itself.

## How it is put together

| Folder | What it holds |
|---|---|
| `src/ui` | Screens. They only draw state and pass on taps. |
| `src/core` | Calling for help, answering others, friends and settings, in plain TypeScript with an injected clock. |
| `src/api` | The app API (contract 0.1), the HTTP connection and strict checks on every reply. |
| `src/mock` | A stand-in backend that runs inside the app. |
| `src/adapters` | Interfaces for what the phone provides. Only secure storage is real. |
| `src/dev` | Developer panel, fault injection and the link to the local backend. |
| `scripts` | The local backend with its invented people. |
| `e2e`, `e2e-local` | Maestro flows shared by both platforms. |

One rule shapes the code: the app never claims more than it knows. An unconfirmed request is shown
as unconfirmed, and "responded" is never shown as "arrived".
