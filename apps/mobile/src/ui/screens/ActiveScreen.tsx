import { StyleSheet, Text, View } from 'react-native';
import type { HelpState } from '../../core/helpState';
import { useStrings } from '../../i18n';
import { Button, Page, Rhythm, Txt, useAnnounce } from '../parts';
import { PinPad } from '../PinPad';
import { color, levelColor, radius, space } from '../theme';

type Active = Extract<HelpState, { phase: 'active' }>;

export function ActiveScreen({ state, onClose }: { state: Active; onClose: () => void }) {
  const t = useStrings();
  const { event, connected, syncedAt } = state;
  const { responder_count: count, radius_mi: miles, location_status: location } = event;
  const headline = count > 0 ? t.active.responded(count) : t.active.nobody;
  const nobodyReachable = miles === null && location !== 'unavailable';
  useAnnounce(headline);

  return (
    <Page footer={<Button look="outline" label={t.active.close} onPress={onClose} testID="close-help" />}>
      <Rhythm level={event.level} tint={levelColor[event.level]} live={connected} />
      <Txt kind="heading" testID="active">
        {t.active.title(event.level)}
      </Txt>

      {connected ? null : <Notice text={t.active.lost(clockTime(syncedAt))} testID="connection-lost" />}
      {location === 'unavailable' ? <Notice text={t.active.locationMissing} testID="no-location" /> : null}
      {nobodyReachable ? <Notice text={t.active.noFriends} testID="no-friends" /> : null}

      <View style={styles.responders}>
        <Text style={styles.count} testID="responders" maxFontSizeMultiplier={1.1}>
          {headline}
        </Text>
        {event.approach.map((group) => (
          <Txt key={group.from} kind="heading">
            {t.active.approach(group.from, group.distance_mi, group.count)}
          </Txt>
        ))}
        {count > 0 ? <Txt kind="note">{t.active.respondedNote}</Txt> : null}
      </View>

      <View style={styles.facts}>
        <Fact done text={t.active.accepted} />
        <Fact
          done={event.notification_state === 'accepted'}
          text={t.active.notify[event.notification_state]}
        />
        {miles === null ? null : (
          <Fact
            done={event.notification_state === 'accepted'}
            text={t.active.radius(miles)}
            note={count < 10 && miles < 5 ? t.active.widening : undefined}
          />
        )}
        {location === 'unavailable' ? null : (
          <Fact
            done={location === 'fresh'}
            text={location === 'fresh' ? t.active.locationFresh : t.active.locationStale}
          />
        )}
        <Fact text={t.active.siren} />
      </View>
      <Txt kind="note">{t.not911}</Txt>
    </Page>
  );
}

export function PinScreen({
  state,
  onPin,
  onBack,
}: {
  state: Active;
  onPin: (pin: string) => void;
  onBack: () => void;
}) {
  const t = useStrings();
  const { disarm } = state;
  const checking = disarm.step === 'checking';
  const error = disarm.step === 'entering' ? disarm.error : null;
  return (
    <PinPad
      title={t.pin.title}
      busy={checking}
      message={checking ? t.pin.checking : error && t.pin.errors[error]}
      onDone={onPin}
      footer={<Button look="outline" label={t.pin.keepGoing} onPress={onBack} disabled={checking} testID="keep-calling" />}
    />
  );
}

function Fact({ text, note, done }: { text: string; note?: string; done?: boolean }) {
  return (
    <View style={styles.fact} accessible>
      <View style={[styles.mark, done && styles.markDone]} />
      <View style={styles.factText}>
        <Txt>{text}</Txt>
        {note ? <Txt kind="note">{note}</Txt> : null}
      </View>
    </View>
  );
}

function Notice({ text, testID }: { text: string; testID: string }) {
  return (
    <View style={styles.notice} testID={testID} accessible>
      <Txt style={styles.noticeText}>{text}</Txt>
    </View>
  );
}

const clockTime = (time: number) => {
  const date = new Date(time);
  return [date.getHours(), date.getMinutes(), date.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
};

const styles = StyleSheet.create({
  responders: { gap: space.s, paddingVertical: space.m },
  count: { color: color.silver, fontSize: 44, lineHeight: 52, fontWeight: '900' },
  facts: { gap: space.m, backgroundColor: color.kerb, borderRadius: radius, padding: space.m },
  fact: { flexDirection: 'row', gap: 12 },
  factText: { flex: 1 },
  mark: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: color.dim, marginTop: 7 },
  markDone: { backgroundColor: color.silver, borderColor: color.silver },
  notice: { backgroundColor: color.silver, borderRadius: radius, padding: space.m },
  noticeText: { color: color.ink, fontWeight: '700' },
});
