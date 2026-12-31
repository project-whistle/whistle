import type { FailReason, Problem } from '../../core/helpState';
import type { Level } from '../../domain/types';
import { useStrings } from '../../i18n';
import { Button, Page, Rhythm, Txt, useAnnounce } from '../parts';
import { levelColor } from '../theme';

export function SubmittingScreen({ level, problem }: { level: Level; problem: Problem | null }) {
  const t = useStrings();
  const title = problem ? t.submitting.unknownTitle : t.submitting.title;
  useAnnounce(title);
  return (
    <Page footer={<Txt kind="note">{t.not911}</Txt>}>
      <Rhythm level={level} tint={levelColor[level]} live />
      <Txt kind="title" testID="submitting">
        {title}
      </Txt>
      <Txt>{problem ? t.submitting.unknown(problem) : t.submitting.waiting}</Txt>
    </Page>
  );
}

export function FailedScreen({
  reason,
  onRetry,
  onDismiss,
}: {
  reason: FailReason;
  onRetry: () => void;
  onDismiss: () => void;
}) {
  const t = useStrings();
  const { title, body } = t.failed[reason];
  useAnnounce(`${title}. ${body}`);
  return (
    <Page
      footer={
        <>
          <Button label={t.failed.retry} onPress={onRetry} testID="retry" />
          <Button look="outline" label={t.failed.dismiss} onPress={onDismiss} testID="dismiss-failure" />
        </>
      }
    >
      <Txt kind="title" testID="failed">
        {title}
      </Txt>
      <Txt>{body}</Txt>
      <Txt kind="note">{t.not911}</Txt>
    </Page>
  );
}
