import { useState } from 'react';
import type { ActionError } from '../../core/confirmed';
import type { FriendChange } from '../../domain/types';
import { useStrings } from '../../i18n';
import { useApp, useStore } from '../AppContext';
import { BackButton, ConfirmButton, Message, ToggleRow } from '../form';
import { Badge, Button, LinkRow, Page, Panel, Row, Txt } from '../parts';
import { FriendRequests } from './AddFriend';

/** The list stays current because FriendRequests keeps asking. */
export function FriendsScreen({
  onFriend,
  onAdd,
  onNotify,
  onClose,
}: {
  onFriend: (id: string) => void;
  onAdd: () => void;
  onNotify: () => void;
  onClose: () => void;
}) {
  const t = useStrings();
  const { friends, settings } = useApp().services;
  const state = useStore(friends);
  const mode = useStore(settings)?.mode;

  const outgoing = state.requests.filter((request) => request.direction === 'outgoing');

  return (
    <Page footer={<BackButton onPress={onClose} />}>
      <Txt kind="title">{t.friends.title}</Txt>
      {state.connected ? null : <Message text={t.common.noConnection} testID="friends-lost" />}
      <FriendRequests />

      {state.friends.length > 0 || outgoing.length > 0 ? (
        <Panel>
          {state.friends.map((friend) => (
            <LinkRow
              key={friend.id}
              icon="person"
              text={friend.display_name}
              note={t.friends.state(friend)}
              onPress={() => onFriend(friend.id)}
              testID="friend"
            />
          ))}
          {outgoing.map((request) => (
            <Row key={request.id} icon="clock" text={request.display_name} note={t.friends.waiting} dim />
          ))}
        </Panel>
      ) : (
        <Txt testID="no-friends-yet">{state.loaded ? t.friends.none : t.common.loading}</Txt>
      )}

      {state.friends.length > 0 && mode === 'B' ? (
        <Panel>
          <LinkRow
            icon="bell"
            text={t.friends.notNotified}
            note={t.friends.notNotifiedHint}
            onPress={onNotify}
            testID="friends-to-notify"
          />
        </Panel>
      ) : null}

      <Button icon="addPerson" label={t.addFriend.title} onPress={onAdd} testID="add" />
    </Page>
  );
}

export function FriendScreen({ id, onClose }: { id: string; onClose: () => void }) {
  const t = useStrings();
  const { friends } = useApp().services;
  const friend = useStore(friends).friends.find((other) => other.id === id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ActionError | null>(null);

  const act = async (run: () => Promise<ActionError | null>) => {
    setBusy(true);
    const result = await run();
    setBusy(false);
    setError(result);
    return result;
  };
  if (!friend) {
    return (
      <Page key="gone" centered footer={<BackButton onPress={onClose} />}>
        <Badge icon="person" size={96} />
        <Txt center testID="friend-gone">{t.friends.gone}</Txt>
      </Page>
    );
  }
  const change = (part: FriendChange) => void act(() => friends.change(friend.id, part));
  const toggle = (key: 'notify_on_my_whistle' | 'receive_their_whistle', icon: 'whistle' | 'bell') => (
    <ToggleRow
      icon={icon}
      label={t.friends[key]}
      note={t.friends.notes[key]}
      value={friend[key]}
      disabled={busy || friend.blocked}
      onChange={(value) => change({ [key]: value })}
      testID={key}
    />
  );
  return (
    <Page footer={<BackButton onPress={onClose} />}>
      <Txt kind="title">{friend.display_name}</Txt>
      {error ? <Message text={t.common.errors[error]} testID="friend-error" /> : null}
      {friend.blocked ? <Message text={t.friends.blockedNote} testID="friend-blocked" /> : null}
      <Panel>
        {toggle('notify_on_my_whistle', 'whistle')}
        {toggle('receive_their_whistle', 'bell')}
      </Panel>
      <Txt kind="note">{t.friends.quietly}</Txt>
      {friend.blocked ? (
        <Button
          look="quiet"
          label={t.friends.unblock}
          disabled={busy}
          onPress={() => change({ blocked: false })}
          testID="unblock"
        />
      ) : (
        <>
          <ConfirmButton
            label={t.friends.block}
            question={t.friends.blockQuestion}
            disabled={busy}
            onConfirm={() => change({ blocked: true })}
            testID="block"
          />
          <ConfirmButton
            label={t.friends.remove}
            question={t.friends.removeQuestion}
            disabled={busy}
            onConfirm={() => void act(() => friends.remove(friend.id))}
            testID="remove-friend"
          />
        </>
      )}
    </Page>
  );
}
