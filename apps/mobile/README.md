# Whistle app (prototype)

One React Native + TypeScript codebase for iOS and Android, built with Expo.

**This is a simulation.** It sends no notifications, never reads your location, records nothing,
makes no sound unless someone taps “Whistle”, and contacts no server outside this computer. It is not a replacement for 911. All people, positions and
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

The contract tests run the app's own code against the real backend, on a port of their own. The app
sends positions as in contract 0.2. With a backend that reports 0.1, the tests that need positions are
skipped, and the app calls for help without a position. It never falls back to the older form.

Lost connections, timeouts, 503 and 429 are injected inside the app. The banner says so.

## How old a position is

The time of day on a phone can be wrong, so nothing depends on it. Before each position the app fetches a
time anchor from the backend, then measures, and sends the age of the position by a clock that nobody can
set. A position of unknown age is not sent. The call for help never waits more than two seconds for any of
this: it goes out without a position, and the position follows.

The backend numbers the positions. The app asks for the last number that was accepted and sends the next
one, so a restart or a second phone does no harm. What may not have arrived is repeated exactly as it was.

## The whistle

People turn it on and off by hand, and it repeats in between. It is always the same blown note that
flicks up at the end. The rhythm says who it is:

- without a pause: "help me now"
- one long blow every few seconds: "I need help"
- two short ones every few seconds: someone on the way

The sounds are computed by `npm run whistle`, not recorded, and may be reused by any other app that
wants to be recognised.

The whistle goes on while the phone is locked (background mode `audio`). Whoever calls for help needs
their PIN to stop it, and the phone checks that PIN itself, so it works without a connection. Whoever
is on the way can stop it any time, also on the lock screen. The simulator shows that player without
its button.

## Add a friend

The button at the top is on every tab. The QR code holds a `whistle-prototype://add?code=…` link, so
the camera app of the other phone can read it. A link only fills in the code and never sends anything.
In a simulator: `xcrun simctl openurl booted "whistle-prototype://add?code=TEST-1234"`.

Contacts are simulated, and a typed number has to be one of the fictional 555-01xx ones. Adding someone
by phone number is a proposed extension of the contract: the backend from `server/` does not have it
yet, and the app says so.

"Share an invite" opens the share sheet of the phone. The app itself sends nothing. The link only opens
on phones that have this prototype. A released app needs an https link and a page for people without it.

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
| `src/api` | The app API (contract 0.2), the HTTP connection and strict checks on every reply. |
| `src/mock` | A stand-in backend that runs inside the app. |
| `src/adapters` | Interfaces for what the phone provides. Only secure storage, the PIN hash and the hand-blown whistle are real. |
| `modules/slow-hash` | Derives the check value for the PIN with the system's own library. iOS only so far. |
| `modules/whistle-sound` | Repeats a whistle until it is stopped, also while the phone is locked. iOS only so far. |
| `src/dev` | Developer panel, fault injection and the link to the local backend. |
| `scripts` | The local backend with its invented people, and the program that computes the whistles. |
| `e2e`, `e2e-local` | Maestro flows shared by both platforms. |

One rule shapes the code: the app never claims more than it knows. An unconfirmed request is shown
as unconfirmed, and "responded" is never shown as "arrived".
