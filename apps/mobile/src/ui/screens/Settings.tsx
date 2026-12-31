import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { PinError } from '../../core/helpState';
import { useStrings, type Locale } from '../../i18n';
import { LanguagePicker } from '../LanguagePicker';
import { NewPin } from '../NewPin';
import { Button, Page, Txt } from '../parts';
import { PinPad } from '../PinPad';
import { color, radius, space, touch } from '../theme';

export function SettingsScreen({
  locale,
  onLocale,
  onChangePin,
}: {
  locale: Locale;
  onLocale: (locale: Locale) => void;
  onChangePin: () => void;
}) {
  const t = useStrings();
  return (
    <Page>
      <Txt kind="title">{t.settings.title}</Txt>
      <Txt kind="heading">{t.settings.language}</Txt>
      <LanguagePicker locale={locale} onChange={onLocale} />
      <Pressable
        accessibilityRole="button"
        onPress={onChangePin}
        testID="change-pin"
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <Txt kind="heading">{t.settings.pin}</Txt>
        <Txt kind="note">{t.settings.pinHint}</Txt>
      </Pressable>
      <View style={styles.about}>
        <Txt kind="heading">{t.settings.about}</Txt>
        <Txt kind="note">{t.settings.aboutBody}</Txt>
        <Txt kind="note">{t.not911}</Txt>
      </View>
    </Page>
  );
}

export function ChangePinScreen({
  onSave,
  onClose,
}: {
  /** null means saved. */
  onSave: (pin: string, current: string) => Promise<PinError | null>;
  onClose: () => void;
}) {
  const t = useStrings();
  const [current, setCurrent] = useState<string | null>(null);
  const [result, setResult] = useState<PinError | 'saved' | null>(null);

  if (result) {
    return (
      <Page footer={<Button label={t.changePin.done} onPress={onClose} testID="change-pin-done" />}>
        <Txt kind="title" testID={result === 'saved' ? 'change-pin-saved' : 'change-pin-failed'}>
          {result === 'saved' ? t.changePin.saved : t.changePin.failed}
        </Txt>
        {result === 'saved' ? null : <Txt>{t.changePin.reasons[result]}</Txt>}
      </Page>
    );
  }
  if (current === null) {
    return (
      <PinPad
        title={t.changePin.current}
        onDone={setCurrent}
        footer={<Button look="outline" label={t.common.back} onPress={onClose} testID="change-pin-back" />}
      />
    );
  }
  return (
    <NewPin
      title={t.changePin.next}
      body={t.setPin.testOnly}
      onDone={async (pin) => {
        setResult((await onSave(pin, current)) ?? 'saved');
        return true;
      }}
    />
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: touch,
    backgroundColor: color.kerb,
    borderRadius: radius,
    padding: space.m,
    marginTop: space.s,
    gap: 2,
  },
  pressed: { backgroundColor: color.line },
  about: { gap: space.s, marginTop: space.m },
});
