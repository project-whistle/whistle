import { useState } from 'react';
import type { Contact } from '../../adapters/types';
import type { ActionError } from '../../core/confirmed';
import { isTestNumber, phoneFrom, readable } from '../../core/phoneNumber';
import { useStrings } from '../../i18n';
import { useApp } from '../AppContext';
import { BackButton, Message, TextField } from '../form';
import { Button, LinkRow, Page, Panel, Row, Txt } from '../parts';
import { ShareInvite } from '../ShareInvite';

type Ends = { onDone: () => void; onClose: () => void };

export function PhoneScreen({ onDone, onClose }: Ends) {
  const t = useStrings();
  const [text, setText] = useState('+1 ');
  const [problem, setProblem] = useState<'incomplete' | 'onlyTest' | null>(null);
  const [phone, setPhone] = useState<string | null>(null);
  if (phone) return <ConfirmNumber phone={phone} onDone={onDone} onClose={() => setPhone(null)} />;

  const next = () => {
    const typed = phoneFrom(text);
    if (!typed) setProblem('incomplete');
    // Nobody's real number belongs in a prototype.
    else if (!isTestNumber(typed)) setProblem('onlyTest');
    else setPhone(typed);
  };
  return (
    <Page
      footer={
        <>
          <Button label={t.common.next} onPress={next} testID="phone-next" />
          <BackButton onPress={onClose} />
        </>
      }
    >
      <Txt kind="title">{t.phone.title}</Txt>
      <TextField
        label={t.phone.title}
        value={text}
        onChange={(value) => {
          setText(value);
          setProblem(null);
        }}
        onSubmit={next}
        keyboard="phone-pad"
        testID="phone-field"
      />
      {problem ? <Message text={t.phone[problem]} testID={`phone-${problem}`} /> : null}
      <Txt kind="note">{t.phone.simulated}</Txt>
    </Page>
  );
}

/**
 * The real app would open the phone's own contact picker here. It needs no permission and hands
 * over only the person who was picked, never the whole address book.
 */
export function ContactsScreen({ onDone, onClose }: Ends) {
  const t = useStrings();
  const { contacts } = useApp().services;
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Contact | null>(null);
  if (picked) return <ConfirmNumber {...picked} onDone={onDone} onClose={() => setPicked(null)} />;

  const wanted = query.trim().toLowerCase();
  const digits = wanted.replace(/\D/g, '');
  const found = contacts.filter(
    ({ name, phone }) => name.toLowerCase().includes(wanted) || (digits !== '' && phone.includes(digits)),
  );
  return (
    <Page roomToType footer={<BackButton onPress={onClose} />}>
      {/* Makes room while searching, or the keyboard would cover what was found. */}
      {wanted ? null : <Txt kind="title">{t.addFriend.contactsTitle}</Txt>}
      <TextField label={t.addFriend.search} hint={t.addFriend.search} value={query} onChange={setQuery} testID="contact-search" />
      {wanted ? null : <Txt kind="note">{t.addFriend.contactsNote}</Txt>}
      {found.length > 0 ? (
        <Panel>
          {found.map((contact) => (
            <LinkRow
              key={contact.phone}
              icon="person"
              text={contact.name}
              note={readable(contact.phone)}
              onPress={() => setPicked(contact)}
              testID="contact"
            />
          ))}
        </Panel>
      ) : (
        <Txt testID="no-contact">{t.addFriend.notFound}</Txt>
      )}
    </Page>
  );
}

/**
 * The last look before a request goes to a number. Nothing here says whether that person has the
 * app, so an invite is always offered as well.
 */
function ConfirmNumber({ name, phone, onDone, onClose }: Partial<Contact> & { phone: string } & Ends) {
  const t = useStrings();
  const { friends } = useApp().services;
  const [state, setState] = useState<ActionError | 'working' | 'sent' | null>(null);

  if (state === 'sent') {
    return (
      <Page key="sent" centered footer={<Button label={t.common.done} onPress={onDone} testID="contact-done" />}>
        <Txt kind="title" center testID="contact-sent">
          {t.addFriend.sent}
        </Txt>
        <Txt center>{t.addFriend.sentNote}</Txt>
        <Txt kind="note" center>{t.share.notSure}</Txt>
        <ShareInvite look="button" />
      </Page>
    );
  }
  const send = async () => {
    setState('working');
    setState((await friends.requestByPhone(phone)) ?? 'sent');
  };
  return (
    <Page
      footer={
        <>
          <Button
            label={t.friends.sendRequest}
            disabled={state === 'working'}
            onPress={() => void send()}
            testID="send-to-contact"
          />
          <BackButton onPress={onClose} />
        </>
      }
    >
      <Txt kind="title">{name ?? readable(phone)}</Txt>
      {name ? <Txt>{readable(phone)}</Txt> : null}
      {state === 'refused' ? (
        <>
          <Message text={t.addFriend.noPhone} testID="contact-refused" />
          <ShareInvite look="button" />
        </>
      ) : null}
      {state === 'unconfirmed' ? <Message text={t.common.errors.unconfirmed} testID="contact-unconfirmed" /> : null}
      <Panel>
        <Row icon="alert" text={t.friends.warning} strong />
        <Row icon="shield" text={t.addFriend.onlyThisNumber} />
      </Panel>
    </Page>
  );
}
