import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useStrings, type Locale } from '../../i18n';
import { LanguagePicker } from '../LanguagePicker';
import { NewPins } from '../NewPins';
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

/** Every failure reads the same here, so this page never hints at a running event. */
export function ChangePinScreen({
  onCurrent,
  onSave,
  onClose,
}: {
  onCurrent: (pin: string) => Promise<void>;
  onSave: (change: { current: string; pin: string; decoy: string | null }) => Promise<boolean>;
  onClose: () => void;
}) {
  const t = useStrings();
  const [step, setStep] = useState<'current' | 'checking' | 'next' | 'saved' | 'failed'>('current');
  const [current, setCurrent] = useState('');

  if (step === 'current' || step === 'checking') {
    return (
      <PinPad
        title={t.changePin.current}
        busy={step === 'checking'}
        message={step === 'checking' ? t.pin.checking : null}
        onDone={async (pin) => {
          setCurrent(pin);
          setStep('checking');
          await onCurrent(pin);
          setStep('next');
        }}
        footer={<Button look="outline" label={t.common.back} onPress={onClose} testID="change-pin-back" />}
      />
    );
  }
  if (step === 'next') {
    return (
      <NewPins
        title={t.changePin.next}
        body={t.changePin.nextHint}
        onDone={async (pin, decoy) => {
          setStep((await onSave({ current, pin, decoy })) ? 'saved' : 'failed');
          return true;
        }}
      />
    );
  }
  return (
    <Page footer={<Button label={t.changePin.done} onPress={onClose} testID="change-pin-done" />}>
      <Txt kind="title" testID={`change-pin-${step}`}>
        {t.changePin[step]}
      </Txt>
      {step === 'failed' ? <Txt>{t.changePin.failedBody}</Txt> : null}
    </Page>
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
