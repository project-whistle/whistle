import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { HelpState } from '../../core/helpState';
import { useStrings } from '../../i18n';
import { Button, Panel, Row, Txt, useAnnounce, useLandscape } from '../parts';
import { Message } from '../form';
import { PinPad } from '../PinPad';
import { Radar } from '../Radar';
import { WhistleBar } from '../WhistleButton';
import { color, space } from '../theme';

type Active = Extract<HelpState, { phase: 'active' }>;

export function ActiveScreen({
  state,
  onClose,
  onSilence,
}: {
  state: Active;
  onClose: () => void;
  onSilence: () => void;
}) {
  const t = useStrings();
  const landscape = useLandscape();
  const { width, height } = useWindowDimensions();
  const { event, connected, syncedAt, locationIssue } = state;
  const { responder_count: count, radius_mi: miles, location_status: location } = event;
  const headline = count > 0 ? t.active.responded(count) : t.active.nobody;
  const notified = event.notification_state === 'accepted';
  // No range means friends only, unless there is no position.
  const nobodyReachable =
    miles === null && location !== 'unavailable' && event.notification_state === 'unconfirmed';
  useAnnounce(headline);

  const radar = (
    <Radar
      level={event.level}
      approach={event.approach}
      calling={connected && event.notification_state !== 'unconfirmed'}
      size={landscape ? Math.min(height - 110, width * 0.42) : Math.min(width - 48, Math.max(height * 0.33, 250), 420)}
    />
  );
  const close = <Button fill look="quiet" label={t.active.close} onPress={onClose} testID="close-help" />;

  return (
    <View style={[styles.screen, landscape && styles.wide]}>
      {landscape ? <View style={styles.radarSide}>{radar}</View> : null}
      <View style={styles.flex}>
        <ScrollView contentContainerStyle={styles.content} alwaysBounceVertical={false}>
          <Txt style={styles.level} testID="active">
            {t.active.title(event.level)}
          </Txt>
          {connected ? null : <Message text={t.active.lost(clockTime(syncedAt))} testID="connection-lost" />}
          {locationIssue === 'refused' ? (
            <Message text={t.active.locationRefused(location === 'unavailable')} testID="location-refused" />
          ) : location === 'unavailable' ? (
            <Message text={t.active.locationMissing} testID="no-location" />
          ) : null}
          {nobodyReachable ? <Message text={t.active.noFriends} testID="no-friends" /> : null}
          {landscape ? null : radar}

          <View style={styles.responders}>
            <Text style={styles.count} testID="responders" maxFontSizeMultiplier={1.2}>
              {headline}
            </Text>
            {event.approach.map((group) => (
              <Txt key={group.from} style={styles.centered}>
                {t.active.approach(group.from, group.distance_mi, group.count)}
              </Txt>
            ))}
            {count > 0 ? (
              <Txt kind="note" style={styles.centered}>
                {t.active.respondedNote}
              </Txt>
            ) : null}
          </View>

          <Panel>
            <Row icon="check" text={t.active.accepted} />
            <Row icon="bell" dim={!notified} text={t.active.notify[event.notification_state]} />
            {miles === null ? (
              // Without a position there is no range either.
              location === 'unavailable' ? null : <Row icon="people" dim={!notified} text={t.active.friendsOnly} />
            ) : (
              <Row
                icon="people"
                dim={!notified}
                text={t.active.radius(miles)}
                note={count < 10 && miles < 5 ? t.active.widening : undefined}
              />
            )}
            {location === 'unavailable' ? null : (
              <Row
                icon="pin"
                dim={location !== 'fresh' || locationIssue !== null}
                text={
                  location !== 'fresh'
                    ? t.active.locationStale
                    : locationIssue
                      ? t.active.locationUnconfirmed
                      : t.active.locationFresh
                }
              />
            )}
            <Row icon="sound" dim text={t.active.siren} />
            <Row icon="video" dim text={t.active.recording} />
          </Panel>
          <Txt kind="note" style={styles.centered}>
            {event.approach.length > 0 ? `${t.radar.note}\n${t.not911}` : t.not911}
          </Txt>
        </ScrollView>
        <View style={styles.footer}>
          <WhistleBar sound={event.level} onSilence={onSilence}>{close}</WhistleBar>
        </View>
      </View>
    </View>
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
      footer={<Button look="quiet" label={t.pin.keepGoing} onPress={onBack} disabled={checking} testID="keep-calling" />}
    />
  );
}

const clockTime = (time: number) => {
  const date = new Date(time);
  return [date.getHours(), date.getMinutes(), date.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
};

const styles = StyleSheet.create({
  screen: { flex: 1 },
  wide: { flexDirection: 'row' },
  flex: { flex: 1 },
  radarSide: { justifyContent: 'center', paddingLeft: space.l },
  content: {
    padding: space.l,
    paddingTop: space.s,
    gap: 12,
    alignSelf: 'center',
    width: '100%',
    maxWidth: 640,
  },
  level: { textAlign: 'center', color: color.dim },
  responders: { gap: 4, alignItems: 'center' },
  count: { color: color.text, fontSize: 28, lineHeight: 37, fontWeight: '600', textAlign: 'center' },
  centered: { textAlign: 'center' },
  footer: {
    paddingHorizontal: space.l,
    paddingVertical: space.m,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
});
