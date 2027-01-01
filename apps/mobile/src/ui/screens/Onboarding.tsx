import { useState } from 'react';
import { View } from 'react-native';
import { useStrings, type Locale } from '../../i18n';
import { Message } from '../form';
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
  onSignIn,
  onPin,
  onDone,
}: {
  locale: Locale;
  onLocale: (locale: Locale) => void;
  onSignIn: () => Promise<'new' | 'has_pin' | 'failed'>;
  onPin: (pin: string) => Promise<boolean>;
  onDone: () => void;
}) {
  const t = useStrings();
  const [step, setStep] = useState<'welcome' | 'language' | 'sign_in' | 'pin' | 'has_pin'>('welcome');
  const [signIn, setSignIn] = useState<'ready' | 'working' | 'failed'>('ready');

  if (step === 'language') {
    return <LanguageScreen locale={locale} onChange={onLocale} onClose={() => setStep('welcome')} />;
  }

  if (step === 'welcome') {
    return (
      <Page
        key="welcome"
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
      <Page
        centered
        footer={
          <Button
            label={t.signIn.action}
            disabled={signIn === 'working'}
            onPress={() => {
              setSignIn('working');
              void onSignIn().then((result) => {
                if (result === 'failed') return setSignIn('failed');
                setStep(result === 'has_pin' ? 'has_pin' : 'pin');
              });
            }}
            testID="sign-in"
          />
        }
      >
        <Badge icon="person" size={96} />
        <Txt kind="heading">{t.signIn.name}</Txt>
        <Txt kind="title" center>{t.signIn.title}</Txt>
        <Txt center>{t.signIn.body}</Txt>
        {signIn === 'failed' ? <Message text={t.signIn.failed} testID="sign-in-failed" /> : null}
      </Page>
    );
  }

  if (step === 'has_pin') {
    return (
      <Page centered footer={<Button label={t.common.done} onPress={onDone} testID="keep-pin" />}>
        <Badge icon="lock" size={96} />
        <Txt kind="title" center>{t.signIn.hasPin}</Txt>
        <Txt center>{t.signIn.hasPinBody}</Txt>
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
