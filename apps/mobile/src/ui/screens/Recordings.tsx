import { useState } from 'react';
import type { Recording } from '../../adapters/types';
import { useStrings } from '../../i18n';
import { useApp } from '../AppContext';
import { BackButton, ConfirmButton, Message } from '../form';
import { Badge, Button, LinkRow, Page, Panel, Row, Txt } from '../parts';
import { usePolled } from '../usePolled';

/** null until the first list has arrived. */
function useRecordings() {
  const { recordings } = useApp().services;
  const [list, setList] = useState<Recording[] | null>(null);
  const refresh = async () => setList(await recordings.list());
  usePolled(refresh, 2_000);
  return { list, refresh };
}

export function RecordingsScreen({ onOpen, onClose }: { onOpen: (id: string) => void; onClose: () => void }) {
  const t = useStrings();
  const { list } = useRecordings();
  return (
    <Page footer={<BackButton onPress={onClose} />}>
      <Txt kind="title">{t.recordings.title}</Txt>
      <Message text={t.recordings.simulated} testID="recordings-simulated" />
      {list === null || list.length === 0 ? (
        <Txt testID="no-recordings">{list ? t.recordings.none : t.common.loading}</Txt>
      ) : (
        <Panel>
          {list.map((recording) => (
            <LinkRow
              key={recording.id}
              icon="video"
              text={t.recordings.name(t.levels[recording.level], t.common.time(recording.started_at))}
              note={t.recordings.upload(recording.parts.uploaded, recording.parts.total)}
              onPress={() => onOpen(recording.id)}
              testID="recording"
            />
          ))}
        </Panel>
      )}
    </Page>
  );
}

export function RecordingScreen({ id, onClose }: { id: string; onClose: () => void }) {
  const t = useStrings();
  const { recordings } = useApp().services;
  const { list, refresh } = useRecordings();
  const [refused, setRefused] = useState(false);
  const recording = list?.find((other) => other.id === id);
  const footer = <BackButton onPress={onClose} />;
  if (!recording) {
    return (
      <Page key="gone" centered footer={footer}>
        <Badge icon="video" size={96} />
        <Txt center testID="recording-gone">{list ? t.recordings.gone : t.common.loading}</Txt>
      </Page>
    );
  }
  const { parts, locked_until: locked } = recording;
  const complete = recording.ended_at !== null && parts.uploaded === parts.total;
  return (
    <Page footer={footer}>
      <Txt kind="title">{t.recordings.name(t.levels[recording.level], t.common.time(recording.started_at))}</Txt>
      <Message text={t.recordings.simulated} />
      <Panel>
        <Row
          icon="video"
          text={t.recordings.upload(parts.uploaded, parts.total)}
          note={
            recording.ended_at === null
              ? t.recordings.stillRunning
              : complete
                ? t.recordings.uploadDone
                : t.recordings.uploading
          }
        />
        <Row
          icon="lock"
          text={locked === null ? t.recordings.notLocked : t.recordings.locked(t.common.date(locked))}
          note={t.recordings.deletedOn(t.common.date(recording.deleted_on))}
        />
      </Panel>
      {recording.export === 'ready' ? (
        <Panel>
          <Row icon="check" text={t.recordings.exportReady} note={t.recordings.exportReadyNote} strong />
        </Panel>
      ) : (
        <Button
          label={recording.export === 'preparing' ? t.recordings.exporting : t.recordings.export}
          disabled={!complete || recording.export === 'preparing'}
          onPress={() => void recordings.export(id).then(refresh)}
          testID="export"
        />
      )}
      {refused ? <Message text={t.recordings.cannotDelete} testID="cannot-delete" /> : null}
      <ConfirmButton
        label={t.recordings.remove}
        question={t.recordings.removeQuestion}
        onConfirm={() =>
          void recordings.remove(id).then((removed) => {
            setRefused(!removed);
            return refresh();
          })
        }
        testID="remove-recording"
      />
      <Txt kind="note">{t.recordings.owner}</Txt>
    </Page>
  );
}
