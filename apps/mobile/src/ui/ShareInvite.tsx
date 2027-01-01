import { useRef, useState } from 'react';
import { inviteLink } from '../core/inviteLink';
import type { Invite } from '../domain/types';
import { useStrings } from '../i18n';
import { useApp } from './AppContext';
import { Message } from './form';
import { Button, LinkRow } from './parts';

/**
 * Hands an invite to the phone's share sheet. This app sends nothing and does not learn who gets it.
 * Every invite works once, so a new one is made after each that was shared.
 */
export function ShareInvite({ look, invite }: { look: 'row' | 'button'; invite?: Invite }) {
  const t = useStrings();
  const { friends, share } = useApp().services;
  const unused = useRef<Invite | null>(null);
  const [state, setState] = useState<'working' | 'failed' | null>(null);

  const open = async () => {
    if (state === 'working') return;
    setState('working');
    const ready = invite ?? unused.current ?? (await friends.invite());
    if (typeof ready !== 'object') return setState('failed');
    try {
      const shared = await share(t.share.message(inviteLink(ready.code), ready.code));
      unused.current = shared ? null : ready;
      setState(null);
    } catch {
      setState('failed');
    }
  };
  const action = { onPress: () => void open(), testID: 'share-invite' };
  return (
    <>
      {look === 'row' ? (
        <LinkRow icon="share" text={t.share.title} note={t.share.note} {...action} />
      ) : (
        <Button look="quiet" icon="share" label={t.share.title} disabled={state === 'working'} {...action} />
      )}
      {state === 'failed' ? <Message text={t.share.failed} testID="share-failed" /> : null}
    </>
  );
}
