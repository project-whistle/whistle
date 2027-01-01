import { useEffect, useState } from 'react';
import type { HelpController } from '../core/HelpController';
import type { HelpState } from '../core/helpState';
import { useApp, useStore } from './AppContext';
import { ActiveScreen, PinScreen } from './screens/ActiveScreen';
import { CountdownScreen } from './screens/CountdownScreen';
import { FailedScreen, SubmittingScreen } from './screens/SendScreens';
import { StopWhistleScreen } from './screens/StopWhistleScreen';

/** Everything between pressing a button and being closed. It replaces the tabs entirely. */
export function Help({ state, controller }: { state: Exclude<HelpState, { phase: 'idle' }>; controller: HelpController }) {
  const whistling = useStore(useApp().services.whistle).sounding?.place === 'help';
  const [silencing, setSilencing] = useState(false);
  useEffect(() => {
    if (!whistling) setSilencing(false);
  }, [whistling]);
  if (silencing && whistling) return <StopWhistleScreen onBack={() => setSilencing(false)} />;
  const onSilence = () => setSilencing(true);

  switch (state.phase) {
    case 'countdown':
      return <CountdownScreen level={state.level} endsAt={state.endsAt} onCancel={() => controller.cancel()} />;
    case 'submitting':
      return <SubmittingScreen level={state.level} problem={state.problem} onSilence={onSilence} />;
    case 'failed':
      return (
        <FailedScreen
          level={state.level}
          reason={state.reason}
          onRetry={() => controller.retry()}
          // Leaving would end the whistle, so it takes the PIN as well.
          onDismiss={whistling ? onSilence : () => controller.dismissFailure()}
          onSilence={onSilence}
        />
      );
    case 'active':
      return state.disarm.step === 'closed' ? (
        <ActiveScreen state={state} onClose={controller.openDisarm} onSilence={onSilence} />
      ) : (
        <PinScreen
          state={state}
          onPin={(pin) => void controller.submitPin(pin)}
          onBack={controller.dismissDisarm}
        />
      );
  }
}
