import { useState } from 'react';
import type { ActionError } from '../../core/confirmed';
import type { Mode, SettingsChange } from '../../domain/types';
import { useStrings } from '../../i18n';
import { useApp, useStore } from '../AppContext';
import { BackButton, Choices, Message, Stepper, ToggleRow } from '../form';
import { Page, Panel, Txt } from '../parts';
import { usePolled } from '../usePolled';

const modes: Mode[] = ['B', 'A', 'AB'];

/** Who gets notified, and what this phone receives. Shows only what the backend confirmed. */
export function NotifyScreen({ onClose }: { onClose: () => void }) {
  const t = useStrings();
  const { settings, friends } = useApp().services;
  const saved = useStore(settings);
  const people = useStore(friends);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ActionError | null>(null);
  usePolled(() => Promise.all([settings.load(), friends.refresh()]), 15_000);

  const change = async (part: SettingsChange) => {
    setBusy(true);
    setError(await settings.change(part));
    setBusy(false);
  };
  const reachable = people.friends.filter((f) => f.notify_on_my_whistle && !f.blocked).length;

  return (
    <Page footer={<BackButton onPress={onClose} />}>
      <Txt kind="title">{t.notify.title}</Txt>
      {error ? <Message text={t.common.errors[error]} testID="notify-error" /> : null}
      {saved === null ? (
        <Txt>{t.common.loading}</Txt>
      ) : (
        <>
          <Txt kind="heading">{t.notify.whom}</Txt>
          <Panel>
            <Choices
              options={modes.map((value) => ({ value, ...t.notify.modes[value] }))}
              value={saved.mode}
              onChange={(mode) => void change({ mode })}
              disabled={busy}
              testID="mode"
            />
          </Panel>
          {saved.mode !== 'B' && people.loaded && reachable === 0 ? (
            <Message text={saved.mode === 'A' ? t.notify.nobody : t.notify.noFriendsYet} testID="notify-nobody" />
          ) : null}
          {saved.mode === 'B' ? null : (
            <Panel>
              <Txt>{t.notify.radius}</Txt>
              <Stepper
                value={saved.friend_radius_mi}
                shown={t.notify.miles(saved.friend_radius_mi)}
                step={0.5}
                min={0.5}
                max={5}
                disabled={busy}
                onChange={(friend_radius_mi) => void change({ friend_radius_mi })}
                labels={t.notify}
                testID="radius"
              />
            </Panel>
          )}
          <Panel>
            <ToggleRow
              icon="sound"
              label={t.notify.silent}
              note={t.notify.silentNote}
              value={saved.silent}
              disabled={busy}
              onChange={(silent) => void change({ silent })}
              testID="silent"
            />
            <ToggleRow
              icon="bell"
              label={t.notify.receive}
              note={t.notify.receiveNote}
              value={saved.receive_alerts}
              disabled={busy}
              onChange={(receive_alerts) => void change({ receive_alerts })}
              testID="receive-alerts"
            />
          </Panel>
        </>
      )}
    </Page>
  );
}
