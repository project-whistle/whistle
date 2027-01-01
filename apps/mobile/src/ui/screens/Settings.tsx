import { useState } from 'react';
import type { PinError } from '../../core/helpState';
import { useStrings } from '../../i18n';
import { useApp, useStore } from '../AppContext';
import type { IconName } from '../Icon';
import { NewPin } from '../NewPin';
import { Badge, Button, LinkRow, Page, Panel, Row, Txt } from '../parts';
import { PinPad } from '../PinPad';

type SettingsPage = 'language' | 'notify' | 'friends' | 'note' | 'sound' | 'pin' | 'recordings' | 'privacy';

export function SettingsScreen({ onOpen }: { onOpen: (page: SettingsPage) => void }) {
  const t = useStrings();
  const { services, prefs } = useApp();
  const settings = useStore(services.settings);
  const link = (page: SettingsPage, icon: IconName, text: string, note: string) => (
    <LinkRow icon={icon} text={text} note={note} onPress={() => onOpen(page)} testID={`open-${page}`} />
  );
  return (
    <Page>
      <Txt kind="title">{t.settings.title}</Txt>
      <Panel>
        {link('notify', 'bell', t.notify.title, settings ? t.notify.modes[settings.mode].label : t.common.loading)}
        {link('friends', 'people', t.friends.title, t.friends.hint)}
        {link('note', 'person', t.note.title, prefs.note || t.note.empty)}
        {link('sound', 'whistle', t.whistle.title, t.whistle.hint)}
      </Panel>
      <Panel>
        {link('pin', 'lock', t.settings.pin, t.settings.pinHint)}
        {link('recordings', 'video', t.recordings.title, t.recordings.hint)}
      </Panel>
      <Panel>
        {link('language', 'globe', t.settings.language, t.languageName)}
        {link('privacy', 'shield', t.privacy.title, t.privacy.hint)}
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
      <Page centered footer={<Button label={t.common.done} onPress={onClose} testID="change-pin-done" />}>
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
