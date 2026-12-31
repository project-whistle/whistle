import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Level } from '../../domain/types';
import { useStrings } from '../../i18n';
import { Rhythm, useLandscape } from '../parts';
import { color, levelColor, radius, space } from '../theme';

/** Two buttons and nothing else. New features do not go here. */
export function WhistleScreen({ onPress }: { onPress: (level: Level) => void }) {
  const landscape = useLandscape();
  return (
    <View style={[styles.screen, landscape && styles.wide]}>
      <Call level="need_help" onPress={onPress} />
      <Call level="help_now" onPress={onPress} />
    </View>
  );
}

function Call({ level, onPress }: { level: Level; onPress: (level: Level) => void }) {
  const t = useStrings();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.levels[level]}
      accessibilityHint={t.levelHints[level]}
      onPress={() => onPress(level)}
      testID={`call-${level}`}
      style={({ pressed }) => [styles.call, { backgroundColor: levelColor[level] }, pressed && styles.pressed]}
    >
      <Rhythm level={level} tint={color.ink} />
      <View>
        <Text style={styles.name} maxFontSizeMultiplier={1} adjustsFontSizeToFit numberOfLines={2}>
          {t.levels[level]}
        </Text>
        <Text style={styles.hint} maxFontSizeMultiplier={1.4}>
          {t.levelHints[level]}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: space.s, gap: space.s },
  wide: { flexDirection: 'row' },
  call: { flex: 1, borderRadius: radius, padding: space.l, justifyContent: 'space-between' },
  pressed: { opacity: 0.75 },
  name: { color: color.ink, fontSize: 52, lineHeight: 60, fontWeight: '900' },
  hint: { color: color.ink, fontSize: 18, lineHeight: 25, fontWeight: '600', marginTop: space.s },
});
