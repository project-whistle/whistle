import { ActivityIndicator } from 'react-native';
import type { FailReason, Problem } from '../../core/helpState';
import type { Level } from '../../domain/types';
import { useStrings } from '../../i18n';
import { Orb } from '../Orb';
import { Badge, Button, Page, Txt, useAnnounce } from '../parts';
import { levelLook } from '../theme';
import { WhistleBar } from '../WhistleButton';

/** No waves here: they would look as if the call were already out. */
export function SubmittingScreen({
  level,
  problem,
  onSilence,
}: {
  level: Level;
  problem: Problem | null;
  onSilence: () => void;
}) {
  const t = useStrings();
  const title = problem ? t.submitting.unknownTitle : t.submitting.title;
  useAnnounce(title);
  return (
    <Page
      centered
      footer={
        <>
          <Txt kind="note" center>{t.not911}</Txt>
          {/* The one thing that helps while nobody has been told yet. */}
          <WhistleBar sound={level} onSilence={onSilence} look="quiet" />
        </>
      }
    >
      <Orb level={level} size={132} halo={20}>
        <ActivityIndicator size="large" color={levelLook[level].ink} />
      </Orb>
      <Txt kind="title" center testID="submitting">
        {title}
      </Txt>
      <Txt center>{problem ? t.submitting.unknown(problem) : t.submitting.waiting}</Txt>
    </Page>
  );
}

export function FailedScreen({
  level,
  reason,
  onRetry,
  onDismiss,
  onSilence,
}: {
  level: Level;
  reason: FailReason;
  onRetry: () => void;
  onDismiss: () => void;
  onSilence: () => void;
}) {
  const t = useStrings();
  const { title, body } = t.failed[reason];
  useAnnounce(`${title}. ${body}`);
  return (
    <Page
      centered
      footer={
        <>
          <Button label={reason === 'unknown' ? t.failed.goOn : t.failed.retry} onPress={onRetry} testID="retry" />
          <WhistleBar sound={level} onSilence={onSilence} look="quiet">
            <Button fill look="quiet" label={t.failed.dismiss} onPress={onDismiss} testID="dismiss-failure" />
          </WhistleBar>
        </>
      }
    >
      <Badge icon="alert" size={96} />
      <Txt kind="title" center testID="failed">
        {title}
      </Txt>
      <Txt center>{body}</Txt>
      <Txt kind="note" center>{t.not911}</Txt>
    </Page>
  );
}
