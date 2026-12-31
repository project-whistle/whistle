import { Pressable, StyleSheet, View } from 'react-native';
import { locales, strings, useStrings, type Locale } from '../i18n';
import { Icon } from './Icon';
import { Button, Page, Panel, Txt } from './parts';
import { color, space, touch } from './theme';

/** A list, so there is room for many languages. Each one is written in its own language. */
export function LanguageScreen({
  locale,
  onChange,
  onClose,
}: {
  locale: Locale;
  onChange: (locale: Locale) => void;
  onClose: () => void;
}) {
  const t = useStrings();
  return (
    <Page footer={<Button look="quiet" label={t.common.back} onPress={onClose} testID="language-back" />}>
      <Txt kind="title">{t.settings.language}</Txt>
      <Panel>
        <View accessibilityRole="radiogroup">
          {locales.map((value) => (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityState={{ checked: value === locale }}
              onPress={() => {
                onChange(value);
                onClose();
              }}
              testID={`locale-${value}`}
              style={({ pressed }) => [styles.option, pressed && styles.pressed]}
            >
              <Txt style={[styles.name, value === locale && styles.chosen]}>{strings[value].languageName}</Txt>
              {value === locale ? <Icon name="check" tint={color.text} /> : null}
            </Pressable>
          ))}
        </View>
      </Panel>
    </Page>
  );
}

/** Shows the current language on the first page, where a wrong one must be easy to leave. */
export function LanguageButton({ onPress }: { onPress: () => void }) {
  const t = useStrings();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t.settings.language}: ${t.languageName}`}
      onPress={onPress}
      testID="language"
      style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
    >
      <Icon name="globe" size={20} tint={color.text} />
      <Txt maxFontSizeMultiplier={1.5}>{t.languageName}</Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  option: { minHeight: touch, flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: space.s },
  pressed: { opacity: 0.6 },
  name: { flex: 1, fontSize: 18, lineHeight: 26 },
  chosen: { fontWeight: '600' },
  pill: {
    alignSelf: 'center',
    minHeight: 44,
    borderRadius: 22,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    backgroundColor: color.key,
  },
});
