import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import type { OpenAlert } from '../../core/AlertsController';
import { useStrings } from '../../i18n';
import { useApp } from '../AppContext';
import { BackButton, Message } from '../form';
import { Badge, Button, LinkRow, Page, Panel, Row, Txt, useAnnounce, useLandscape } from '../parts';
import { TargetRadar } from '../Radar';
import { color } from '../theme';
import { WhistleBar } from '../WhistleButton';
import { NoteScreen } from './NoteScreen';

/** Someone else needs help. One question only: might you go? */
export function AlertScreen({ open }: { open: OpenAlert }) {
  const t = useStrings();
  const { services, prefs, onPrefs } = useApp();
  const { alerts } = services;
  const landscape = useLandscape();
  const { width, height } = useWindowDimensions();
  const [editing, setEditing] = useState(false);
  const { alert, route, connected, sending, error, navigating, over } = open;
  const title = t.alert.title(alert.level, alert.friend_name);
  const place = route ? t.alert.where(route.towards, route.miles) : t.alert.nowhere;
  useAnnounce(over ? t.alert.over[over].title : `${title}. ${place}`);

  if (over) {
    return (
      <Page
        key="over"
        centered
        footer={<Button label={t.common.done} onPress={() => alerts.close()} testID="alert-done" />}
      >
        <Badge icon="check" size={96} />
        <Txt kind="title" center testID={`alert-${over}`}>
          {t.alert.over[over].title}
        </Txt>
        <Txt center>{t.alert.over[over].body}</Txt>
      </Page>
    );
  }

  if (editing) {
    return (
      <NoteScreen
        note={prefs.note}
        onSave={(note) => {
          onPrefs({ note });
          setEditing(false);
        }}
        onClose={() => setEditing(false)}
      />
    );
  }

  const arrived = alert.exact !== null && route !== null && route.miles === 0;
  const footer = (
    <>
      {/* Down here it is always on screen, however small the phone or large the text. */}
      <Txt center style={styles.stayBack} testID="stay-back">
        {t.alert.stayBack}
      </Txt>
      {!alert.responded ? (
        <Button
          label={sending ? t.alert.sending : t.alert.mightGo}
          disabled={sending}
          onPress={() => void alerts.respond(prefs.note || null)}
          testID="might-go"
        />
      ) : (
        <WhistleBar sound="coming" look="quiet">
          {navigating ? (
            <Button fill label={t.alert.stopNavigation} onPress={() => alerts.stopNavigation()} testID="stop-navigation" />
          ) : (
            <Button
              fill
              label={t.alert.navigate}
              disabled={!alert.exact}
              onPress={() => alerts.startNavigation()}
              testID="navigate"
            />
          )}
        </WhistleBar>
      )}
      <BackButton onPress={() => alerts.close()} />
    </>
  );

  return (
    <Page footer={footer}>
      <View testID="alert">
        <Txt kind="title" center maxFontSizeMultiplier={1.15}>
          {title}
        </Txt>
      </View>
      {connected ? null : <Message text={t.alert.lost} testID="alert-lost" />}
      {error ? <Message text={t.alert.errors[error]} testID="alert-error" /> : null}
      <TargetRadar
        level={alert.level}
        route={route}
        exact={alert.exact !== null}
        size={landscape ? Math.min(height * 0.5, width * 0.4) : Math.min(width - 48, Math.max(height * 0.3, 190), 400)}
      />
      <View style={styles.where}>
        <Txt kind="title" center maxFontSizeMultiplier={1.15} testID="alert-where">
          {arrived ? t.alert.arrived : place}
        </Txt>
        <Txt kind="note" center testID={alert.exact ? 'alert-exact' : 'alert-approx'}>
          {alert.exact
            ? alert.responded
              ? t.alert.exactNote
              : t.alert.friendNote
            : alert.approx
              ? t.alert.approxNote
              : open.checking
                ? t.alert.checking
                : t.alert.noPosition}
        </Txt>
      </View>
      <Panel>
        <Row
          icon="people"
          text={t.alert.responded(alert.responder_count)}
          note={alert.responded ? t.alert.youResponded : t.alert.respondedNote}
        />
        <Row icon="hand" text={t.alert.together} note={t.alert.togetherNote} />
        {alert.responded ? <Row icon="whistle" text={t.alert.friendly} note={t.alert.friendlyNote} /> : null}
        {navigating ? <Row icon="pin" text={t.alert.navigating} note={t.alert.navigatingNote} /> : null}
        {alert.responded ? null : (
          <LinkRow
            icon="person"
            text={prefs.note ? t.alert.withNote(prefs.note) : t.alert.addNote}
            note={t.note.unverified}
            onPress={() => setEditing(true)}
            testID="edit-note"
          />
        )}
      </Panel>
      <Txt kind="note" center style={{ color: color.dim }}>
        {t.not911}
      </Txt>
    </Page>
  );
}

const styles = StyleSheet.create({ where: { gap: 4 }, stayBack: { fontWeight: '600' } });
