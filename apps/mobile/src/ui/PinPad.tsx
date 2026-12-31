import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useStrings } from '../i18n';
import { Icon } from './Icon';
import { Txt, useAnnounce, useLandscape } from './parts';
import { color, space } from './theme';

const LENGTH = 6;
const rows = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['', '0', 'delete']];

/**
 * A full page for typing a PIN. It has its own keys instead of the system keyboard: larger, and
 * nothing gets remembered. Only the explanation scrolls, so large text never moves the keys away.
 */
export function PinPad({
  title,
  body,
  message,
  busy,
  footer,
  onDone,
}: {
  title: string;
  body?: string;
  message?: string | null;
  busy?: boolean;
  footer?: ReactNode;
  onDone: (pin: string) => void;
}) {
  const t = useStrings();
  const [pin, setPin] = useState('');
  const landscape = useLandscape();
  const { width, height } = useWindowDimensions();
  const size = landscape ? Math.min(64, height * 0.165) : Math.min(82, height * 0.098, width * 0.23);
  const round = { width: size, height: size, borderRadius: size / 2 };
  useAnnounce(message ?? title);

  const press = (key: string) => {
    if (busy) return;
    if (key === 'delete') return setPin(pin.slice(0, -1));
    const next = pin + key;
    if (next.length < LENGTH) return setPin(next);
    setPin('');
    onDone(next);
  };

  const progress = (
    <View>
      <View accessible accessibilityLabel={t.common.digits(pin.length)} style={styles.dots}>
        {Array.from({ length: LENGTH }, (_, i) => (
          <View key={i} style={[styles.dot, (busy || i < pin.length) && styles.dotOn]} />
        ))}
      </View>
      <Txt center style={styles.message} testID="pin-message" maxFontSizeMultiplier={1.5}>
        {message ?? ' '}
      </Txt>
    </View>
  );
  const keys = rows.map((row, i) => (
    <View key={i} style={styles.row}>
      {row.map((key) =>
        key === '' ? (
          <View key="empty" style={round} />
        ) : (
          <Pressable
            key={key}
            accessibilityRole="button"
            accessibilityLabel={key === 'delete' ? t.common.delete : key}
            onPress={() => press(key)}
            testID={`pin-${key}`}
            style={({ pressed }) => [styles.key, round, pressed && styles.keyPressed]}
          >
            {key === 'delete' ? (
              <Icon name="delete" size={28} tint={color.text} />
            ) : (
              <Text style={styles.keyText} maxFontSizeMultiplier={1.3}>
                {key}
              </Text>
            )}
          </Pressable>
        ),
      )}
    </View>
  ));

  return (
    <View style={[styles.page, landscape && styles.pageWide]}>
      <View style={styles.side}>
        <ScrollView contentContainerStyle={styles.head} alwaysBounceVertical={false}>
          <Txt kind="title" center maxFontSizeMultiplier={1.1}>{title}</Txt>
          {body ? <Txt kind="note" center>{body}</Txt> : null}
        </ScrollView>
        {progress}
        {landscape ? footer : null}
      </View>
      {landscape ? (
        <ScrollView style={styles.side} contentContainerStyle={styles.keys} alwaysBounceVertical={false}>
          {keys}
        </ScrollView>
      ) : (
        <View style={styles.keys}>{keys}</View>
      )}
      {landscape ? null : footer}
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    padding: space.l,
    paddingBottom: space.m,
    gap: space.m,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  pageWide: { flexDirection: 'row', gap: space.xl, maxWidth: 1000, paddingVertical: space.m },
  side: { flex: 1 },
  head: { flexGrow: 1, justifyContent: 'center', gap: space.s, paddingBottom: space.m },
  dots: { flexDirection: 'row', gap: space.m, alignSelf: 'center' },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.5, borderColor: color.dim },
  dotOn: { backgroundColor: color.text, borderColor: color.text },
  message: { fontWeight: '600', marginTop: 12 },
  keys: { gap: 12, flexGrow: 0 },
  row: { flexDirection: 'row', justifyContent: 'center', gap: space.l },
  key: {
    backgroundColor: color.key,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyPressed: { backgroundColor: color.pressed },
  keyText: { color: color.text, fontSize: 30, fontWeight: '400' },
});
