import { Pressable, StyleSheet } from 'react-native';
import { locales, strings, useStrings, type Locale } from '../i18n';
import { BackButton, Choices } from './form';
import { Icon } from './Icon';
import { Page, Panel, Txt } from './parts';
import { color, space } from './theme';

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
    <Page footer={<BackButton onPress={onClose} />}>
      <Txt kind="title">{t.settings.language}</Txt>
      <Panel>
        <Choices
          options={locales.map((value) => ({ value, label: strings[value].languageName }))}
          value={locale}
          onChange={(value) => {
            onChange(value);
            onClose();
          }}
          testID="locale"
        />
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
  pressed: { opacity: 0.6 },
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
