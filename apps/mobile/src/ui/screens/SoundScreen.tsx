import { useEffect } from 'react';
import type { WhistleSound } from '../../adapters/types';
import { useStrings } from '../../i18n';
import { useApp, useStore } from '../AppContext';
import { BackButton, Message } from '../form';
import type { IconName } from '../Icon';
import { Button, Page, Panel, Row, Txt } from '../parts';

/** People can only recognise a whistle that they have heard before. */
export function SoundScreen({ onClose }: { onClose: () => void }) {
  const t = useStrings();
  const { whistle } = useApp().services;
  const { sounding, problem } = useStore(whistle);
  useEffect(() => () => whistle.leave('try'), [whistle]);
  const sample = (sound: WhistleSound, icon: IconName) => {
    const on = sounding?.sound === sound;
    return (
      <Panel>
        <Row icon={icon} text={t.whistle.sounds[sound].name} note={t.whistle.sounds[sound].note} strong />
        <Button
          look="quiet"
          icon={on ? 'close' : 'whistle'}
          label={on ? t.whistle.stop : t.whistle.listen}
          onPress={() => (on ? whistle.stop() : void whistle.blow('try', sound, t.whistle.sounds[sound].title))}
          testID={`listen-${sound}`}
        />
      </Panel>
    );
  };
  return (
    <Page footer={<BackButton onPress={onClose} />}>
      <Txt kind="title">{t.whistle.title}</Txt>
      <Txt>{t.whistle.body}</Txt>
      {problem ? <Message text={t.whistle.problems[problem.kind]} testID="whistle-problem" /> : null}
      {sample('help_now', 'whistle')}
      {sample('need_help', 'hand')}
      {sample('coming', 'people')}
      <Panel>
        <Row icon="alert" text={t.whistle.copied} />
        <Row icon="sound" text={t.whistle.loudNote} />
        <Row icon="lock" text={t.whistle.lockNote} />
      </Panel>
    </Page>
  );
}
