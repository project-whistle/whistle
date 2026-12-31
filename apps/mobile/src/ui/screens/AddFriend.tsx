import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import type { ActionError } from '../../core/confirmed';
import { inviteLink } from '../../core/inviteLink';
import type { Invite } from '../../domain/types';
import { useStrings } from '../../i18n';
import { useApp, useStore } from '../AppContext';
import { BackButton, Message, TextField } from '../form';
import { Button, LinkRow, Page, Panel, Row, Txt, useLandscape } from '../parts';
import { QrCode } from '../QrCode';
import { space } from '../theme';
import { ShareInvite } from '../ShareInvite';
import { usePolled } from '../usePolled';

const REFRESH_MS = 3_000;

/** People who want to be friends, wherever the person happens to be waiting for them. */
export function FriendRequests() {
  const t = useStrings();
  const { friends } = useApp().services;
  const incoming = useStore(friends).requests.filter((request) => request.direction === 'incoming');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ActionError | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  usePolled(() => friends.refresh(), REFRESH_MS);

  const decide = async (id: string, name: string, decision: 'accept' | 'decline') => {
    setBusy(true);
    const result = await friends.decide(id, decision);
    setError(result);
    setAdded(result === null && decision === 'accept' ? name : null);
    setBusy(false);
  };
  return (
    <>
      {error ? <Message text={t.common.errors[error]} testID="friends-error" /> : null}
      {added ? <Message text={t.addFriend.added(added)} testID="friend-added" /> : null}
      {incoming.length > 0 ? (
        <Panel>
          <Txt kind="note">{t.friends.warning}</Txt>
          {incoming.map(({ id, display_name: name }) => (
            <View key={id} style={styles.request}>
              <Row icon="person" text={name} note={t.friends.wantsToAdd} strong />
              <View style={styles.pair}>
                <View style={styles.half}>
                  <Button
                    look="quiet"
                    label={t.friends.decline}
                    disabled={busy}
                    onPress={() => void decide(id, name, 'decline')}
                    testID="decline-friend"
                  />
                </View>
                <View style={styles.half}>
                  <Button
                    label={t.friends.accept}
                    disabled={busy}
                    onPress={() => void decide(id, name, 'accept')}
                    testID="accept-friend"
                  />
                </View>
              </View>
            </View>
          ))}
        </Panel>
      ) : null}
    </>
  );
}

type Way = 'myCode' | 'phone' | 'contacts' | 'code';

/** Every way to add someone, one tap away from every tab. What it means to add someone comes first. */
export function AddFriendScreen({ onOpen, onClose }: { onOpen: (way: Way) => void; onClose: () => void }) {
  const t = useStrings();
  return (
    <Page footer={<BackButton onPress={onClose} />}>
      <Txt kind="title" testID="add-friend">
        {t.addFriend.title}
      </Txt>
      <Txt>{t.friends.warning}</Txt>
      <FriendRequests />
      <Panel>
        <LinkRow
          icon="qr"
          text={t.addFriend.faceToFace}
          note={t.addFriend.faceToFaceNote}
          onPress={() => onOpen('myCode')}
          testID="add-face-to-face"
        />
        <LinkRow
          icon="phone"
          text={t.addFriend.byPhone}
          note={t.addFriend.byPhoneNote}
          onPress={() => onOpen('phone')}
          testID="add-by-phone"
        />
        <LinkRow
          icon="contacts"
          text={t.addFriend.byContact}
          note={t.addFriend.byContactNote}
          onPress={() => onOpen('contacts')}
          testID="add-by-contact"
        />
        <ShareInvite look="row" />
        <LinkRow
          icon="keypad"
          text={t.addFriend.byCode}
          note={t.addFriend.byCodeNote}
          onPress={() => onOpen('code')}
          testID="add-by-code"
        />
      </Panel>
      <Txt kind="note">{t.friends.bothConfirm}</Txt>
    </Page>
  );
}

/** One code for both: shown as a picture to someone here, or told to someone who is not. */
export function MyCodeScreen({ onClose }: { onClose: () => void }) {
  const t = useStrings();
  const { friends } = useApp().services;
  const { width, height } = useWindowDimensions();
  const landscape = useLandscape();
  const [result, setResult] = useState<Invite | ActionError | 'working'>('working');
  const invite = typeof result === 'object' ? result : null;
  const create = async () => {
    setResult('working');
    setResult(await friends.invite());
  };
  useEffect(() => {
    let current = true;
    void friends.invite().then((made) => current && setResult(made));
    return () => {
      current = false;
    };
  }, [friends]);
  return (
    <Page
      footer={
        <>
          <Button
            look="quiet"
            label={invite || result === 'working' ? t.addFriend.another : t.addFriend.tryAgain}
            disabled={result === 'working'}
            onPress={() => void create()}
            testID="another-code"
          />
          <BackButton onPress={onClose} />
        </>
      }
    >
      <Txt kind="title" center>
        {t.addFriend.scanMe}
      </Txt>
      <FriendRequests />
      {result === 'working' ? <Txt center>{t.common.loading}</Txt> : null}
      {result === 'refused' || result === 'unconfirmed' ? (
        <Message text={t.addFriend.noCode} testID="invite-error" />
      ) : null}
      {invite ? (
        <>
          <QrCode
            value={inviteLink(invite.code)}
            size={landscape ? Math.min(height * 0.5, 260) : Math.min(width * 0.62, height * 0.34, 300)}
            label={t.addFriend.qrLabel}
          />
          <Txt kind="note" center>{t.addFriend.scanHow}</Txt>
          <Panel>
            <Txt kind="note" center>{t.addFriend.orTell}</Txt>
            <Txt kind={invite.code.length > 16 ? 'heading' : 'title'} center selectable testID="invite-code">
              {invite.code}
            </Txt>
            <ShareInvite look="button" invite={invite} />
            <Txt kind="note" center>{t.addFriend.codeNote}</Txt>
          </Panel>
        </>
      ) : null}
    </Page>
  );
}

export function EnterCodeScreen({
  scanned = '',
  onMyCode,
  onDone,
  onClose,
}: {
  /** From an invite link. It only fills in the field: the person still decides. */
  scanned?: string;
  onMyCode: () => void;
  onDone: () => void;
  onClose: () => void;
}) {
  const t = useStrings();
  const { friends } = useApp().services;
  const [code, setCode] = useState(scanned);
  const [state, setState] = useState<ActionError | 'working' | null>(null);
  const send = async () => {
    if (!code.trim() || state === 'working') return;
    setState('working');
    const error = await friends.request(code.trim());
    if (error) setState(error);
    else onDone();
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
      <Txt kind="title">{scanned ? t.addFriend.scanned : t.friends.enterCode}</Txt>
      <TextField
        label={t.friends.enterCode}
        hint={t.addFriend.byCode}
        value={code}
        onChange={setCode}
        onSubmit={() => void send()}
        testID="code-field"
      />
      {state === 'refused' ? <Message text={t.friends.badCode} testID="bad-code" /> : null}
      {state === 'unconfirmed' ? <Message text={t.common.errors.unconfirmed} testID="code-unconfirmed" /> : null}
      <Txt kind="note">{t.friends.warning}</Txt>
      {scanned ? null : (
        <>
          <Txt kind="note">{t.friends.tryCode}</Txt>
          <Panel>
            <LinkRow icon="qr" text={t.addFriend.giveMine} onPress={onMyCode} testID="give-my-code" />
          </Panel>
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  request: { gap: 12 },
  pair: { flexDirection: 'row', gap: space.s },
  half: { flex: 1 },
});
