import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { AppState, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { devTools } from './src/devTools';
import { strings, StringsProvider } from './src/i18n';
import { clearPrefs, loadPrefs, savePrefs, type Prefs } from './src/prefs';
import type { Services } from './src/core/buildServices';
import { codeFrom } from './src/core/inviteLink';
import { backend, createServices, forgetEverything, store, world } from './src/services';
import { AppProvider, useStore } from './src/ui/AppContext';
import { Help } from './src/ui/Help';
import { Backdrop } from './src/ui/Orb';
import { AlertScreen } from './src/ui/screens/AlertScreen';
import { Onboarding } from './src/ui/screens/Onboarding';
import { AddFriendButton, Tabs } from './src/ui/Tabs';
import { color, space } from './src/ui/theme';

type Session = { services: Services; prefs: Prefs };

/** Everything a cold start does. The developer panel can run it again. */
async function openSession(): Promise<Session> {
  if (devTools) await devTools.restoreWorld(store, world);
  const prefs = await loadPrefs(store);
  const services = createServices();
  services.start();
  return { services, prefs };
}

const closeSession = ({ services }: Session) => services.dispose();

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  // An invite link waits here until there is room for it. It never covers a running call.
  const [scanned, setScanned] = useState<string | null>(null);
  const forgetScanned = useCallback(() => setScanned(null), []);

  useEffect(() => {
    const read = ({ url }: { url?: string | null }) => {
      const code = codeFrom(url);
      if (code) setScanned(code);
    };
    void Linking.getInitialURL().then((url) => read({ url }));
    const listener = Linking.addEventListener('url', read);
    return () => listener.remove();
  }, []);

  useEffect(() => {
    let current = true;
    void openSession().then((next) => (current ? setSession(next) : closeSession(next)));
    return () => {
      current = false;
    };
  }, []);

  const restart = async (prepare?: () => Promise<unknown>) => {
    if (session) closeSession(session);
    setSession(null);
    await prepare?.();
    setSession(await openSession());
  };

  return (
    <SafeAreaProvider style={styles.root}>
      <StatusBar style="light" />
      {session ? <Main session={session} onRestart={restart} scanned={scanned} onShown={forgetScanned} /> : null}
    </SafeAreaProvider>
  );
}

type MainProps = {
  session: Session;
  onRestart: (prepare?: () => Promise<unknown>) => Promise<void>;
  scanned: string | null;
  onShown: () => void;
};

function Main({ session, onRestart, scanned, onShown }: MainProps) {
  const { services } = session;
  const [prefs, setPrefs] = useState(session.prefs);
  const [panelOpen, setPanelOpen] = useState(false);
  const help = useSyncExternalStore(services.help.subscribe, services.help.getState);
  const { open } = useStore(services.alerts);
  const t = strings[prefs.locale];

  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      // "inactive" is a passing state, such as the notification shade being open.
      if (state === 'inactive') return;
      services.setForeground(state === 'active');
    });
    return () => listener.remove();
  }, [services]);

  const banner = t.simBanner + (devTools?.worldLabel(world, prefs.locale) ?? '');

  const change = (part: Partial<Prefs>) => {
    const next = { ...prefs, ...part };
    setPrefs(next);
    void savePrefs(store, next).catch(() => undefined);
  };

  const content = () => {
    if (devTools && panelOpen) {
      return (
        <devTools.DevPanel
          locale={prefs.locale}
          world={world}
          backend={backend()}
          onWorld={() => void devTools?.saveWorld(store, world)}
          onSource={(source) =>
            // Another backend has another account, so this starts over. Only the language stays.
            void onRestart(async () => {
              world.source = source;
              await Promise.all([
                devTools?.saveWorld(store, world),
                forgetEverything(),
                savePrefs(store, { locale: prefs.locale, onboarded: false, note: '' }),
              ]);
            })
          }
          onRestart={() => void onRestart()}
          onReset={() => void onRestart(() => Promise.all([forgetEverything(), clearPrefs(store)]))}
          onAlerts={() => void services.alerts.refresh()}
          onClose={() => setPanelOpen(false)}
        />
      );
    }
    if (!prefs.onboarded) {
      return (
        <Onboarding
          locale={prefs.locale}
          onLocale={(locale) => change({ locale })}
          onSignIn={async () => {
            await services.settings.load();
            const settings = services.settings.getState();
            return settings === null ? 'failed' : settings.has_disarm ? 'has_pin' : 'new';
          }}
          onPin={async (pin) => (await services.help.savePin(pin)) === null}
          onDone={() => change({ onboarded: true })}
        />
      );
    }
    // The person's own call always comes before anyone else's.
    if (help.phase !== 'idle') return <Help state={help} controller={services.help} />;
    if (open) return <AlertScreen open={open} />;
    return <Tabs scanned={scanned} onShown={onShown} />;
  };

  // The tab bar leaves room for the home indicator itself.
  const tabsShown = prefs.onboarded && !panelOpen && help.phase === 'idle' && !open;

  return (
    <StringsProvider value={t}>
      <AppProvider value={{ services, prefs, onPrefs: change }}>
        <Backdrop />
        <SafeAreaView style={styles.flex} edges={['top', 'left', 'right']}>
          <View style={styles.top}>
            {tabsShown ? <View style={styles.side} /> : null}
            <Pressable
              disabled={!devTools}
              onPress={() => setPanelOpen((open) => !open)}
              testID="sim-banner"
              accessibilityLabel={banner}
              hitSlop={10}
              style={styles.banner}
            >
              <Text style={styles.bannerText} maxFontSizeMultiplier={1.5}>
                {banner}
              </Text>
            </Pressable>
            {tabsShown ? (
              <View style={styles.side}>
                <AddFriendButton />
              </View>
            ) : null}
          </View>
          <SafeAreaView style={styles.flex} edges={tabsShown ? [] : ['bottom']}>
            {content()}
          </SafeAreaView>
        </SafeAreaView>
      </AppProvider>
    </StringsProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.night },
  flex: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.m },
  /** Both sides alike, so that the banner stays in the middle. */
  side: { width: 44, flexGrow: 1, alignItems: 'flex-end' },
  banner: {
    flexShrink: 1,
    backgroundColor: color.key,
    borderRadius: 99,
    paddingVertical: 5,
    paddingHorizontal: 14,
    marginVertical: 6,
    marginHorizontal: space.s,
  },
  bannerText: { color: color.text, fontSize: 13, lineHeight: 18, fontWeight: '500', textAlign: 'center' },
});
