import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { ActionError } from '../../core/confirmed';
import type { FriendChange, Invite } from '../../domain/types';
import { useStrings } from '../../i18n';
import { useApp, useStore } from '../AppContext';
import { BackButton, ConfirmButton, Message, TextField, ToggleRow } from '../form';
import { Badge, Button, LinkRow, Page, Panel, Row, Txt } from '../parts';
import { space } from '../theme';
import { usePolled } from '../usePolled';

const REFRESH_MS = 4_000;

export function FriendsScreen({
  onFriend,
  onInvite,
  onCode,
  onNotify,
  onClose,
}: {
  onFriend: (id: string) => void;
  onInvite: () => void;
  onCode: () => void;
  onNotify: () => void;
  onClose: () => void;
}) {
  const t = useStrings();
  const { friends, settings } = useApp().services;
  const state = useStore(friends);
  const mode = useStore(settings)?.mode;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ActionError | null>(null);
  usePolled(() => friends.refresh(), REFRESH_MS);

  const decide = async (id: string, decision: 'accept' | 'decline') => {
    setBusy(true);
    setError(await friends.decide(id, decision));
    setBusy(false);
  };
  const incoming = state.requests.filter((request) => request.direction === 'incoming');
  const outgoing = state.requests.filter((request) => request.direction === 'outgoing');

  return (
    <Page footer={<BackButton onPress={onClose} />}>
      <Txt kind="title">{t.friends.title}</Txt>
      {state.connected ? null : <Message text={t.common.noConnection} testID="friends-lost" />}
      {error ? <Message text={t.common.errors[error]} testID="friends-error" /> : null}

      {incoming.length > 0 ? (
        <Panel>
          <Txt kind="note">{t.friends.warning}</Txt>
          {incoming.map((request) => (
            <View key={request.id} style={styles.request}>
              <Row icon="person" text={request.display_name} note={t.friends.wantsToAdd} strong />
              <View style={styles.pair}>
                <View style={styles.half}>
                  <Button
                    look="quiet"
                    label={t.friends.decline}
                    disabled={busy}
                    onPress={() => void decide(request.id, 'decline')}
                    testID="decline-friend"
                  />
                </View>
                <View style={styles.half}>
                  <Button
                    label={t.friends.accept}
                    disabled={busy}
                    onPress={() => void decide(request.id, 'accept')}
                    testID="accept-friend"
                  />
                </View>
              </View>
            </View>
          ))}
        </Panel>
      ) : null}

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

      <Button label={t.friends.invite} onPress={onInvite} testID="invite" />
      <Button look="quiet" label={t.friends.enterCode} onPress={onCode} testID="enter-code" />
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
      <Page centered footer={<BackButton onPress={onClose} />}>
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

/** What adding a friend means comes first, in both directions. */
export function InviteScreen({ onClose }: { onClose: () => void }) {
  const t = useStrings();
  const { friends } = useApp().services;
  const [result, setResult] = useState<Invite | ActionError | 'working' | null>(null);
  const invite = typeof result === 'object' ? result : null;
  const create = async () => {
    setResult('working');
    setResult(await friends.invite());
  };
  return (
    <Page
      footer={
        <>
          <Button
            label={invite ? t.friends.another : t.friends.makeCode}
            look={invite ? 'quiet' : 'main'}
            disabled={result === 'working'}
            onPress={() => void create()}
            testID="make-code"
          />
          <BackButton onPress={onClose} />
        </>
      }
    >
      <Txt kind="title">{t.friends.invite}</Txt>
      {result === 'refused' || result === 'unconfirmed' ? (
        <Message text={t.common.errors[result]} testID="invite-error" />
      ) : null}
      {invite ? (
        <Panel>
          <Txt kind="note" center>{t.friends.codeTitle}</Txt>
          <Txt kind="title" center selectable testID="invite-code">
            {invite.code}
          </Txt>
          <Txt kind="note" center>{t.friends.codeNote}</Txt>
        </Panel>
      ) : null}
      <Panel>
        <Row icon="alert" text={t.friends.warning} strong />
        <Row icon="people" text={t.friends.bothConfirm} />
      </Panel>
    </Page>
  );
}

export function EnterCodeScreen({ onClose }: { onClose: () => void }) {
  const t = useStrings();
  const { friends } = useApp().services;
  const [code, setCode] = useState('');
  const [state, setState] = useState<ActionError | 'working' | null>(null);
  const send = async () => {
    if (!code.trim() || state === 'working') return;
    setState('working');
    const error = await friends.request(code.trim());
    if (error) setState(error);
    else onClose();
  };
  return (
    <Page
      footer={
        <>
          <Button
            label={t.friends.sendRequest}
            disabled={!code.trim() || state === 'working'}
            onPress={() => void send()}
            testID="send-request"
          />
          <BackButton onPress={onClose} />
        </>
      }
    >
      <Txt kind="title">{t.friends.enterCode}</Txt>
      <TextField
        label={t.friends.enterCode}
        value={code}
        onChange={setCode}
        onSubmit={() => void send()}
        capitals
        testID="code-field"
      />
      <Txt kind="note">{t.friends.warning}</Txt>
      <Txt kind="note">{t.friends.tryCode}</Txt>
      {state === 'refused' ? <Message text={t.friends.badCode} testID="bad-code" /> : null}
      {state === 'unconfirmed' ? <Message text={t.common.errors.unconfirmed} testID="code-unconfirmed" /> : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  request: { gap: 12 },
  pair: { flexDirection: 'row', gap: space.s },
  half: { flex: 1 },
});
