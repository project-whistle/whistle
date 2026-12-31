import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import type { WhistlePlace } from '../core/WhistleController';
import { useStrings } from '../i18n';
import { useApp, useStore } from './AppContext';
import { Message } from './form';
import { Button } from './parts';
import { space } from './theme';

/** Blows the whistle by hand. Next to it there is room for one other button, with `fill`. */
export function WhistleBar({
  place,
  look = 'main',
  children,
}: {
  place: Exclude<WhistlePlace, 'try'>;
  look?: 'main' | 'quiet';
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
            label={on ? t.whistle.stop : asking ? t.whistle.loud : place === 'help' ? t.whistle.call : t.whistle.answer}
            onPress={() => {
              setAsking(ask);
              if (on) whistle.stop();
              else if (!ask) void whistle.blow(place);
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
