import { useState } from 'react';
import type { StopError } from '../../core/WhistleController';
import { useStrings } from '../../i18n';
import { useApp } from '../AppContext';
import { Button } from '../parts';
import { PinPad } from '../PinPad';

/** Whoever grabs the phone of a person calling for help must not be able to silence it. */
export function StopWhistleScreen({ onBack }: { onBack: () => void }) {
  const t = useStrings();
  const { whistle } = useApp().services;
  const [state, setState] = useState<StopError | 'checking' | null>(null);
  const messages = {
    ...t.pin.errors,
    checking: t.pin.checking,
    close_call: t.whistle.pin.closeCall,
    unconfirmed: t.whistle.pin.unconfirmed,
  };
  return (
    <PinPad
      title={t.whistle.pin.title}
      body={t.whistle.pin.body}
      busy={state === 'checking'}
      message={state && messages[state]}
      onDone={(pin) => {
        setState('checking');
        void whistle.stopWithPin(pin).then(setState);
      }}
      footer={<Button look="quiet" label={t.whistle.pin.back} onPress={onBack} testID="keep-whistling" />}
    />
  );
}
