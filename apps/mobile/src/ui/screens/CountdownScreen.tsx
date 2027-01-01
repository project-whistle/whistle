import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { systemClock } from '../../core/clock';
import type { Level } from '../../domain/types';
import { useStrings } from '../../i18n';
import { Orb } from '../Orb';
import { Button, Txt, useAnnounce, useLandscape } from '../parts';
import { color, levelLook, space } from '../theme';

const STROKE = 7;
const SECONDS = 3;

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
  const landscape = useLandscape();
  const { width, height } = useWindowDimensions();
  const size = landscape ? Math.min(height * 0.52, 260) : Math.min(width * 0.62, height * 0.36, 320);
  const [left, setLeft] = useState(() => secondsUntil(endsAt));
  useEffect(() => {
    const timer = setInterval(() => setLeft(secondsUntil(endsAt)), 100);
    return () => clearInterval(timer);
  }, [endsAt]);
  useAnnounce(`${t.countdown.title(level)}. ${t.countdown.hint}`);

  return (
    <View style={[styles.screen, landscape && styles.wide]}>
      <View style={styles.middle}>
        {landscape ? null : <Txt kind="title" style={styles.centered}>{t.countdown.title(level)}</Txt>}
        <Ring size={size + 52} left={left} tint={levelLook[level].body}>
          <Orb level={level} size={size}>
            <Text
              accessibilityLabel={t.countdown.seconds(left)}
              allowFontScaling={false}
              style={[styles.number, { color: levelLook[level].ink, fontSize: size * 0.52, lineHeight: size * 0.62 }]}
            >
              {left}
            </Text>
          </Orb>
        </Ring>
      </View>
      <View style={landscape ? styles.side : styles.bottom}>
        {landscape ? <Txt kind="title">{t.countdown.title(level)}</Txt> : null}
        <Txt style={!landscape && styles.centered}>{t.countdown.hint}</Txt>
        <Button label={t.common.cancel} onPress={onCancel} testID="cancel-countdown" />
      </View>
    </View>
  );
}

/** One arc per second. It goes out together with its number. */
function Ring({ size, left, tint, children }: { size: number; left: number; tint: string; children: ReactNode }) {
  const r = (size - STROKE) / 2;
  const arc = (2 * Math.PI * r) / SECONDS;
  const gap = STROKE * 2.4;
  return (
    <View style={[styles.ring, { width: size, height: size }]}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        {Array.from({ length: SECONDS }, (_, i) => (
          <Circle
            key={i}
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={i < left ? tint : color.line}
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeDasharray={[arc - gap, arc * SECONDS - arc + gap]}
            strokeDashoffset={-gap / 2}
            // Starts at the top. The first arc to go out is the one just left of it.
            transform={`rotate(${(360 / SECONDS) * i - 90} ${size / 2} ${size / 2})`}
          />
        ))}
      </Svg>
      {children}
    </View>
  );
}

const secondsUntil = (time: number) =>
  Math.min(SECONDS, Math.max(1, Math.ceil((time - systemClock.elapsed()) / 1000)));

const styles = StyleSheet.create({
  screen: { flex: 1, padding: space.l, paddingBottom: space.m },
  wide: { flexDirection: 'row', alignItems: 'center', gap: space.xl },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xl },
  number: { fontWeight: '300', fontVariant: ['tabular-nums'] },
  centered: { textAlign: 'center' },
  bottom: { gap: space.m, width: '100%', maxWidth: 592, alignSelf: 'center' },
  side: { flex: 1, gap: space.m },
  ring: { alignItems: 'center', justifyContent: 'center' },
});
