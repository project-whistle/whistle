import { useState } from 'react';
import type { PinError } from '../../core/helpState';
import { useStrings } from '../../i18n';
import { useApp } from '../AppContext';
import { Button } from '../parts';
import { PinPad } from '../PinPad';

/** Whoever grabs the phone of a person calling for help must not be able to silence it. */
export function StopWhistleScreen({ onBack }: { onBack: () => void }) {
  const t = useStrings();
  const { whistle } = useApp().services;
  const [state, setState] = useState<PinError | 'checking' | null>(null);
  return (
    <PinPad
      title={t.whistle.pin.title}
      body={t.whistle.pin.body}
      busy={state === 'checking'}
      message={state === 'checking' ? t.pin.checking : state && t.pin.errors[state]}
      onDone={(pin) => {
        setState('checking');
        void whistle.stopWithPin(pin).then(setState);
      }}
      footer={<Button look="quiet" label={t.whistle.pin.back} onPress={onBack} testID="keep-whistling" />}
    />
  );
}
