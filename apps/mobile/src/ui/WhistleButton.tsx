import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import type { WhistleSound } from '../adapters/types';
import { useStrings } from '../i18n';
import { useApp, useStore } from './AppContext';
import { Message } from './form';
import { Button } from './parts';
import { space } from './theme';

/** Turns the whistle on and off. Next to it there is room for one other button, with `fill`. */
export function WhistleBar({
  sound,
  look = 'main',
  onSilence,
  children,
}: {
  sound: WhistleSound;
  look?: 'main' | 'quiet';
  /** Asks for the PIN first. Without it, one tap turns the whistle off. */
  onSilence?: () => void;
  children?: ReactNode;
}) {
  const t = useStrings();
  const { whistle, settings } = useApp().services;
  const { sounding, problem } = useStore(whistle);
  const silent = useStore(settings)?.silent !== false;
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!asking) return;
    const timer = setTimeout(() => setAsking(false), 6_000);
    return () => clearTimeout(timer);
  }, [asking]);

  const place = sound === 'coming' ? 'alert' : 'help';
  const on = sounding?.place === place;
  // Someone who calls silently may be hiding, so one wrong tap must not give them away.
  const ask = place === 'help' && silent && !on && !asking;
  return (
    <View style={styles.bar}>
      {problem?.place === place ? <Message text={t.whistle.problems[problem.kind]} testID="whistle-problem" /> : null}
      <View style={styles.pair}>
        <View style={styles.half}>
          <Button
            fill
            icon={on ? 'close' : 'whistle'}
            look={on || asking ? 'main' : look}
            label={on ? t.whistle.stop : asking ? t.whistle.loud : t.whistle.start}
            onPress={() => {
              setAsking(ask);
              if (on) (onSilence ?? whistle.stop.bind(whistle))();
              else if (!ask) void whistle.blow(place, sound, t.whistle.sounds[sound].title);
            }}
            testID={on ? 'stop-whistle' : asking ? 'blow-whistle-confirm' : 'blow-whistle'}
          />
        </View>
        {children ? <View style={styles.half}>{children}</View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { gap: 12 },
  pair: { flexDirection: 'row', gap: space.s, alignItems: 'stretch' },
  half: { flex: 1 },
});
