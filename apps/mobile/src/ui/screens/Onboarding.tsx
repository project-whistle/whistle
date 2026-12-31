import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useStrings, type Locale } from '../../i18n';
import { LanguagePicker } from '../LanguagePicker';
import { NewPin } from '../NewPin';
import { Button, Page, Txt } from '../parts';
import { color, radius, space } from '../theme';

export function Onboarding({
  locale,
  onLocale,
  onPin,
  onDone,
}: {
  locale: Locale;
  onLocale: (locale: Locale) => void;
  onPin: (pin: string) => Promise<boolean>;
  onDone: () => void;
}) {
  const t = useStrings();
  const [step, setStep] = useState<'welcome' | 'sign_in' | 'pin'>('welcome');

  if (step === 'welcome') {
    return (
      <Page footer={<Button label={t.welcome.start} onPress={() => setStep('sign_in')} testID="welcome-start" />}>
        <LanguagePicker locale={locale} onChange={onLocale} />
        <Txt kind="title">{t.welcome.title}</Txt>
        {t.welcome.points.map(([heading, body]) => (
          <View key={heading}>
            <Txt kind="heading">{heading}</Txt>
            <Txt>{body}</Txt>
          </View>
        ))}
        <View style={styles.box}>
          <Txt kind="heading">{t.not911}</Txt>
          <Txt kind="note">{t.welcome.prototype}</Txt>
        </View>
      </Page>
    );
  }

  if (step === 'sign_in') {
    return (
      <Page footer={<Button label={t.signIn.action} onPress={() => setStep('pin')} testID="sign-in" />}>
        <Txt kind="title">{t.signIn.title}</Txt>
        <Txt>{t.signIn.body}</Txt>
        <View style={styles.box}>
          <Txt kind="heading">{t.signIn.name}</Txt>
        </View>
      </Page>
    );
  }

  return (
    <NewPin
      title={t.setPin.title}
      body={t.setPin.body}
      onDone={async (pin) => {
        const saved = await onPin(pin);
        if (saved) onDone();
        return saved;
      }}
    />
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: color.kerb, borderRadius: radius, padding: space.m, gap: space.s },
});
