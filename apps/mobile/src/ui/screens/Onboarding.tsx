import { useState } from 'react';
import { View } from 'react-native';
import { useStrings, type Locale } from '../../i18n';
import type { IconName } from '../Icon';
import { Icon } from '../Icon';
import { LanguageButton, LanguageScreen } from '../LanguagePicker';
import { NewPin } from '../NewPin';
import { Orb } from '../Orb';
import { Badge, Button, Page, Panel, Row, Txt } from '../parts';
import { levelLook } from '../theme';

const pointIcons: IconName[] = ['hand', 'clock', 'people'];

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
  const [step, setStep] = useState<'welcome' | 'language' | 'sign_in' | 'pin'>('welcome');

  if (step === 'language') {
    return <LanguageScreen locale={locale} onChange={onLocale} onClose={() => setStep('welcome')} />;
  }

  if (step === 'welcome') {
    return (
      <Page
        footer={
          <>
            <Txt center style={{ fontWeight: '600' }}>{t.not911}</Txt>
            <Button label={t.welcome.start} onPress={() => setStep('sign_in')} testID="welcome-start" />
          </>
        }
      >
        <LanguageButton onPress={() => setStep('language')} />
        <View style={{ alignItems: 'center' }}>
          <Orb level="help_now" size={76} halo={12}>
            <Icon name="whistle" size={36} tint={levelLook.help_now.ink} />
          </Orb>
        </View>
        <Txt kind="title" center>{t.welcome.title}</Txt>
        <Panel>
          {t.welcome.points.map(([heading, body], i) => (
            <Row key={heading} icon={pointIcons[i] ?? 'info'} text={heading} note={body} strong />
          ))}
        </Panel>
        <Panel>
          <Row icon="info" text={t.welcome.prototype} />
        </Panel>
      </Page>
    );
  }

  if (step === 'sign_in') {
    return (
      <Page centered footer={<Button label={t.signIn.action} onPress={() => setStep('pin')} testID="sign-in" />}>
        <Badge icon="person" size={96} />
        <Txt kind="heading">{t.signIn.name}</Txt>
        <Txt kind="title" center>{t.signIn.title}</Txt>
        <Txt center>{t.signIn.body}</Txt>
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
