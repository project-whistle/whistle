import { useState } from 'react';
import { useStrings } from '../i18n';
import { PinPad } from './PinPad';

/** Picks a PIN by typing it twice. Used on first launch and in settings. */
export function NewPin({
  title,
  body,
  onDone,
}: {
  title: string;
  body: string;
  /** Resolves false when saving failed and the person should start over. */
  onDone: (pin: string) => Promise<boolean>;
}) {
  const t = useStrings();
  const [step, setStep] = useState<'first' | 'again' | 'saving'>('first');
  const [pin, setPin] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const startOver = (reason: string) => {
    setStep('first');
    setMessage(reason);
  };

  const enter = async (typed: string) => {
    if (step === 'first') {
      setPin(typed);
      setStep('again');
      setMessage(null);
      return;
    }
    if (typed !== pin) return startOver(t.setPin.mismatch);
    setStep('saving');
    if (!(await onDone(pin))) startOver(t.setPin.failed);
  };

  return (
    <PinPad
      key={step}
      title={step === 'first' ? title : t.setPin.again}
      body={step === 'first' ? body : undefined}
      message={step === 'saving' ? t.setPin.saving : message}
      busy={step === 'saving'}
      onDone={(typed) => void enter(typed)}
    />
  );
}
