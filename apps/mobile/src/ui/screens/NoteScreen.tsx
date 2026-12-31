import { useState } from 'react';
import { useStrings } from '../../i18n';
import { BackButton, TextField } from '../form';
import { Button, Page, Txt } from '../parts';

const MAX = 20;
const length = (text: string) => [...text].length;

/** What a responder says about themselves. Nobody checks it, and the screen says so. */
export function NoteScreen({
  note,
  onSave,
  onClose,
}: {
  note: string;
  onSave: (note: string) => void;
  onClose: () => void;
}) {
  const t = useStrings();
  const [text, setText] = useState(note);
  const fits = length(text.trim()) <= MAX;
  const save = () => fits && onSave(text.trim());
  return (
    <Page
      footer={
        <>
          <Button label={t.common.save} disabled={!fits} onPress={save} testID="save-note" />
          <BackButton onPress={onClose} />
        </>
      }
    >
      <Txt kind="title">{t.note.title}</Txt>
      {/* Near the top, where the keyboard and the buttons above it never cover it. */}
      <TextField label={t.note.title} value={text} onChange={setText} onSubmit={save} autoFocus testID="note-field" />
      <Txt kind="note">{t.note.count(length(text.trim()), MAX)}</Txt>
      <Txt kind="note">{t.note.body}</Txt>
      <Txt kind="note">{t.note.unverified}</Txt>
    </Page>
  );
}
