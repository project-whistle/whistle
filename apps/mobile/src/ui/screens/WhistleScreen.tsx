import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Level } from '../../domain/types';
import { useStrings } from '../../i18n';
import { Icon } from '../Icon';
import { Orb } from '../Orb';
import { useLandscape } from '../parts';
import { levelLook } from '../theme';

const HALO = 24;
/** Banner and tab bar. */
const CHROME = 118;
export const MIN_BOTTOM = 8;

/** Two buttons and nothing else. New features do not go here. */
export function WhistleScreen({ onPress }: { onPress: (level: Level) => void }) {
  const { width, height } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  const landscape = useLandscape();
  const room = height - top - Math.max(bottom, MIN_BOTTOM) - CHROME;
  // Both balls and their glow fit whatever the phone.
  const big = landscape
    ? Math.min(room - HALO * 2, width * 0.34)
    : Math.min(width * 0.66, (room - HALO * 4) / 1.92, 330);
  return (
    <View style={[styles.screen, landscape && styles.wide]}>
      <Call level="need_help" size={big * 0.9} onPress={onPress} />
      <Call level="help_now" size={big} onPress={onPress} />
    </View>
  );
}

function Call({ level, size, onPress }: { level: Level; size: number; onPress: (level: Level) => void }) {
  const t = useStrings();
  const { ink } = levelLook[level];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.levels[level]}
      accessibilityHint={t.levelHints[level]}
      onPress={() => onPress(level)}
      testID={`call-${level}`}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <Orb level={level} size={size} halo={HALO}>
        <View style={[styles.label, { width: size * 0.86 }]}>
          <Icon name={level === 'help_now' ? 'whistle' : 'hand'} size={size * 0.15} tint={ink} />
          <Text
            style={[styles.name, { color: ink, fontSize: size * 0.14, lineHeight: size * 0.19 }]}
            maxFontSizeMultiplier={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
            numberOfLines={1}
          >
            {t.levels[level]}
          </Text>
          <Text
            style={[styles.hint, { color: ink, fontSize: size * 0.057, lineHeight: size * 0.082 }]}
            maxFontSizeMultiplier={1.05}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
            numberOfLines={3}
          >
            {t.levelHints[level]}
          </Text>
        </View>
      </Orb>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'space-evenly' },
  wide: { flexDirection: 'row' },
  pressed: { transform: [{ scale: 0.96 }], opacity: 0.9 },
  label: { alignItems: 'center' },
  name: { fontWeight: '600', marginTop: 8 },
  hint: { fontWeight: '500', marginTop: 5, textAlign: 'center' },
});
