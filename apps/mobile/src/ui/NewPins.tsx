import { useState } from 'react';
import { useStrings } from '../i18n';
import { Button } from './parts';
import { PinPad } from './PinPad';

type Step = 'real' | 'real_again' | 'decoy' | 'decoy_again' | 'saving';

/** Picks a PIN and an optional decoy PIN. Used on first launch and in settings. */
export function NewPins({
  title,
  body,
  onDone,
}: {
  title: string;
  body: string;
  /** Resolves false when saving failed and the person should start over. */
  onDone: (pin: string, decoy: string | null) => Promise<boolean>;
}) {
  const t = useStrings();
  const [step, setStep] = useState<Step>('real');
  const [real, setReal] = useState('');
  const [decoy, setDecoy] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const go = (next: Step, note: string | null = null) => {
    setStep(next);
    setMessage(note);
  };

  const save = async (chosenDecoy: string | null) => {
    go('saving', t.setPin.saving);
    if (!(await onDone(real, chosenDecoy))) go('real', t.setPin.failed);
  };

  const enter = (pin: string) => {
    switch (step) {
      case 'real':
        setReal(pin);
        return go('real_again');
      case 'real_again':
        return pin === real ? go('decoy') : go('real', t.setPin.mismatch);
      case 'decoy':
        if (pin === real) return setMessage(t.setPin.same);
        setDecoy(pin);
        return go('decoy_again');
      case 'decoy_again':
        return pin === decoy ? void save(pin) : go('decoy', t.setPin.mismatch);
    }
  };

  const first = step === 'real' || step === 'real_again';
  const again = step === 'real_again' || step === 'decoy_again';
  return (
    <PinPad
      key={step}
      title={again ? t.setPin.again : first ? title : t.setPin.decoyTitle}
      body={again ? undefined : first ? body : t.setPin.decoyBody}
      message={message}
      busy={step === 'saving'}
      onDone={enter}
      footer={
        step === 'decoy' ? (
          <Button look="outline" label={t.setPin.skip} onPress={() => void save(null)} testID="skip-decoy" />
        ) : null
      }
    />
  );
}
