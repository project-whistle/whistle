import { useState } from 'react';
import type { PinError } from '../../core/helpState';
import { useStrings } from '../../i18n';
import { NewPin } from '../NewPin';
import { Badge, Button, LinkRow, Page, Panel, Row, Txt } from '../parts';
import { PinPad } from '../PinPad';

export function SettingsScreen({ onLanguage, onChangePin }: { onLanguage: () => void; onChangePin: () => void }) {
  const t = useStrings();
  return (
    <Page>
      <Txt kind="title">{t.settings.title}</Txt>
      <Panel>
        <LinkRow icon="globe" text={t.settings.language} note={t.languageName} onPress={onLanguage} testID="language" />
        <LinkRow icon="lock" text={t.settings.pin} note={t.settings.pinHint} onPress={onChangePin} testID="change-pin" />
      </Panel>
      <Panel>
        <Row icon="info" text={t.settings.about} note={t.settings.aboutBody} strong />
        <Row icon="alert" text={t.not911} />
      </Panel>
    </Page>
  );
}

export function ChangePinScreen({
  onSave,
  onClose,
}: {
  /** null means saved. */
  onSave: (pin: string, current: string) => Promise<PinError | null>;
  onClose: () => void;
}) {
  const t = useStrings();
  const [current, setCurrent] = useState<string | null>(null);
  const [result, setResult] = useState<PinError | 'saved' | null>(null);

  if (result) {
    return (
      <Page centered footer={<Button label={t.changePin.done} onPress={onClose} testID="change-pin-done" />}>
        <Badge icon={result === 'saved' ? 'check' : 'alert'} size={96} />
        <Txt kind="title" center testID={result === 'saved' ? 'change-pin-saved' : 'change-pin-failed'}>
          {result === 'saved' ? t.changePin.saved : t.changePin.failed}
        </Txt>
        {result === 'saved' ? null : <Txt center>{t.changePin.reasons[result]}</Txt>}
      </Page>
    );
  }
  if (current === null) {
    return (
      <PinPad
        title={t.changePin.current}
        onDone={setCurrent}
        footer={<Button look="quiet" label={t.common.back} onPress={onClose} testID="change-pin-back" />}
      />
    );
  }
  return (
    <NewPin
      title={t.changePin.next}
      body={t.setPin.testOnly}
      onDone={async (pin) => {
        setResult((await onSave(pin, current)) ?? 'saved');
        return true;
      }}
    />
  );
}
