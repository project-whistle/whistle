import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Level } from '../../domain/types';
import { useStrings } from '../../i18n';
import { Button, Rhythm, Txt, useAnnounce } from '../parts';
import { color, levelColor, space } from '../theme';

export function CountdownScreen({
  level,
  endsAt,
  onCancel,
}: {
  level: Level;
  endsAt: number;
  onCancel: () => void;
}) {
  const t = useStrings();
  const { bottom } = useSafeAreaInsets();
  const [left, setLeft] = useState(() => secondsUntil(endsAt));
  useEffect(() => {
    const timer = setInterval(() => setLeft(secondsUntil(endsAt)), 100);
    return () => clearInterval(timer);
  }, [endsAt]);
  useAnnounce(`${t.countdown.title(level)}. ${t.countdown.hint}`);

  return (
    <View style={[styles.screen, { backgroundColor: levelColor[level], paddingBottom: space.l + bottom }]}>
      <Rhythm level={level} tint={color.ink} />
      <View style={styles.middle}>
        <Txt kind="title" style={styles.ink}>
          {t.countdown.title(level)}
        </Txt>
        <Text
          accessibilityLabel={t.countdown.seconds(left)}
          maxFontSizeMultiplier={1.1}
          adjustsFontSizeToFit
          numberOfLines={1}
          style={styles.number}
        >
          {left}
        </Text>
      </View>
      <View style={styles.bottom}>
        <Txt kind="heading" style={styles.ink}>
          {t.countdown.hint}
        </Txt>
        <Button look="ink" label={t.common.cancel} onPress={onCancel} testID="cancel-countdown" />
      </View>
    </View>
  );
}

const secondsUntil = (time: number) => Math.max(1, Math.ceil((time - Date.now()) / 1000));

const styles = StyleSheet.create({
  screen: { flex: 1, padding: space.l },
  middle: { flex: 1, justifyContent: 'center' },
  number: { color: color.ink, fontSize: 200, fontWeight: '900', fontVariant: ['tabular-nums'], flexShrink: 1 },
  ink: { color: color.ink },
  bottom: { gap: space.m },
});
