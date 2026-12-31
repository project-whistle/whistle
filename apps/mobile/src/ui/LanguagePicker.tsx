import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Locale } from '../i18n';
import { color, radius, space } from './theme';

const names: [Locale, string][] = [['zh', '中文'], ['en', 'English']];

export function LanguagePicker({ locale, onChange }: { locale: Locale; onChange: (locale: Locale) => void }) {
  return (
    <View style={styles.row} accessibilityRole="radiogroup">
      {names.map(([value, name]) => (
        <Pressable
          key={value}
          accessibilityRole="radio"
          accessibilityState={{ checked: value === locale }}
          onPress={() => onChange(value)}
          testID={`locale-${value}`}
          style={[styles.option, value === locale && styles.chosen]}
        >
          <Text style={[styles.text, value === locale && styles.chosenText]}>{name}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.s },
  option: {
    minHeight: 48,
    paddingHorizontal: space.l,
    borderRadius: radius,
    borderWidth: 2,
    borderColor: color.line,
    justifyContent: 'center',
  },
  chosen: { backgroundColor: color.silver, borderColor: color.silver },
  text: { color: color.silver, fontSize: 17, fontWeight: '600' },
  chosenText: { color: color.ink },
});
