import { StatusBar } from 'expo-status-bar';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { AppState, Pressable, StyleSheet, Text } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { MASK_KEY, type HelpController } from './src/core/HelpController';
import { devTools } from './src/devTools';
import { strings, StringsProvider } from './src/i18n';
import { clearPrefs, loadPrefs, savePrefs, type Prefs } from './src/prefs';
import { backend, createController, store, world } from './src/services';
import { Help } from './src/ui/Help';
import { Onboarding } from './src/ui/screens/Onboarding';
import { Tabs } from './src/ui/Tabs';
import { color, space } from './src/ui/theme';

type Session = { controller: HelpController; prefs: Prefs };

/** Everything a cold start does. The developer panel can run it again. */
async function openSession(): Promise<Session> {
  if (devTools) await devTools.restoreScenario(store, world);
  const prefs = await loadPrefs(store);
  const controller = createController();
  await controller.start();
  return { controller, prefs };
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    let current = true;
    void openSession().then((next) => (current ? setSession(next) : next.controller.dispose()));
    return () => {
      current = false;
    };
  }, []);

  const restart = async () => {
    session?.controller.dispose();
    setSession(null);
    setSession(await openSession());
  };

  return (
    <SafeAreaProvider style={styles.root}>
      <StatusBar style="light" />
      {session ? <Main session={session} onRestart={restart} /> : null}
    </SafeAreaProvider>
  );
}

function Main({ session, onRestart }: { session: Session; onRestart: () => Promise<void> }) {
  const { controller } = session;
  const [prefs, setPrefs] = useState(session.prefs);
  const [panelOpen, setPanelOpen] = useState(false);
  const help = useSyncExternalStore(controller.subscribe, controller.getState);
  const t = strings[prefs.locale];

  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      // "inactive" is a passing state, such as the notification shade being open.
      if (state !== 'inactive') controller.setForeground(state === 'active');
    });
    return () => listener.remove();
  }, [controller]);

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
          backend={backend}
          controller={controller}
          onScenario={() => void devTools?.saveScenario(store, world)}
          onRestart={() => void onRestart()}
          onReset={async () => {
            controller.dispose();
            await Promise.all([backend.reset(), clearPrefs(store), store.remove(MASK_KEY)]);
            await onRestart();
          }}
          onClose={() => setPanelOpen(false)}
        />
      );
    }
    if (!prefs.onboarded) {
      return (
        <Onboarding
          locale={prefs.locale}
          onLocale={(locale) => change({ locale })}
          onPins={(pin, decoy) => controller.savePins({ pin, decoy })}
          onDone={() => change({ onboarded: true })}
        />
      );
    }
    if (help.phase !== 'idle') return <Help state={help} controller={controller} />;
    return <Tabs controller={controller} locale={prefs.locale} onLocale={(locale) => change({ locale })} />;
  };

  // The tab bar and the countdown colour the area under the home indicator themselves.
  const ownsBottom = prefs.onboarded && !panelOpen && (help.phase === 'idle' || help.phase === 'countdown');

  return (
    <StringsProvider value={t}>
      <SafeAreaView style={styles.root} edges={['top', 'left', 'right']}>
        <Pressable
          disabled={!devTools}
          onPress={() => setPanelOpen((open) => !open)}
          testID="sim-banner"
          accessibilityLabel={t.simBanner}
          style={styles.banner}
        >
          <Text style={styles.bannerText} maxFontSizeMultiplier={1.5}>
            {t.simBanner}
          </Text>
        </Pressable>
        <SafeAreaView
          style={styles.root}
          edges={ownsBottom ? [] : ['bottom']}
        >
          {content()}
        </SafeAreaView>
      </SafeAreaView>
    </StringsProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.asphalt },
  banner: { backgroundColor: color.silver, paddingVertical: 6, paddingHorizontal: space.m },
  bannerText: { color: color.ink, fontSize: 14, fontWeight: '700', textAlign: 'center' },
});
