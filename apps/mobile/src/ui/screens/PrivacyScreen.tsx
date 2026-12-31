import { useStrings } from '../../i18n';
import { BackButton } from '../form';
import type { IconName } from '../Icon';
import { Page, Panel, Row, Txt } from '../parts';

const icons: IconName[] = ['pin', 'people', 'video', 'bell', 'lock'];

export function PrivacyScreen({ onClose }: { onClose: () => void }) {
  const t = useStrings();
  return (
    <Page footer={<BackButton onPress={onClose} />}>
      <Txt kind="title">{t.privacy.title}</Txt>
      <Panel>
        <Row icon="info" text={t.privacy.trial} note={t.privacy.trialNote} strong />
      </Panel>
      <Txt kind="heading">{t.privacy.later}</Txt>
      <Panel>
        {t.privacy.points.map(([heading, body], i) => (
          <Row key={heading} icon={icons[i] ?? 'info'} text={heading} note={body} strong />
        ))}
      </Panel>
    </Page>
  );
}
