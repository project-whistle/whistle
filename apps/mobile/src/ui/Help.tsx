import type { HelpController } from '../core/HelpController';
import type { HelpState } from '../core/helpState';
import { ActiveScreen, PinScreen } from './screens/ActiveScreen';
import { CountdownScreen } from './screens/CountdownScreen';
import { FailedScreen, SubmittingScreen } from './screens/SendScreens';

/** Everything between pressing a button and being closed. It replaces the tabs entirely. */
export function Help({ state, controller }: { state: Exclude<HelpState, { phase: 'idle' }>; controller: HelpController }) {
  switch (state.phase) {
    case 'countdown':
      return <CountdownScreen level={state.level} endsAt={state.endsAt} onCancel={() => controller.cancel()} />;
    case 'submitting':
      return <SubmittingScreen level={state.level} problem={state.problem} />;
    case 'failed':
      return (
        <FailedScreen
          reason={state.reason}
          onRetry={() => controller.retry()}
          onDismiss={() => controller.dismissFailure()}
        />
      );
    case 'active':
      return state.disarm.step === 'closed' ? (
        <ActiveScreen state={state} onClose={controller.openDisarm} />
      ) : (
        <PinScreen
          state={state}
          onPin={(pin) => void controller.submitPin(pin)}
          onBack={controller.dismissDisarm}
        />
      );
  }
}
