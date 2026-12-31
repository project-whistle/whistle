import { Pressable, StyleSheet, View } from 'react-native';
import type { AlertItem } from '../core/AlertsController';
import { useStrings } from '../i18n';
import { useApp, useStore } from './AppContext';
import { Icon } from './Icon';
import { Orb } from './Orb';
import { Row, Txt, useAnnounce } from './parts';
import { color, levelLook, radius } from './theme';

/** Stands in for the push message. It takes its own space and never covers the two big buttons. */
export function AlertNotice() {
  const { alerts } = useApp().services;
  const { items, hidden } = useStore(alerts);
  const fresh = items.filter(({ alert }) => !alert.responded && !hidden.includes(alert.id));
  // The most urgent one first, then the newest.
  const [first] = fresh.sort(
    (a, b) =>
      Number(b.alert.level === 'help_now') - Number(a.alert.level === 'help_now') ||
      b.alert.started_at.localeCompare(a.alert.started_at),
  );
  return first ? <Notice item={first} /> : null;
}

function Notice({ item }: { item: AlertItem }) {
  const t = useStrings();
  const { alerts } = useApp().services;
  const { alert } = item;
  const title = t.alert.title(alert.level, alert.friend_name);
  useAnnounce(title);
  return (
    <View style={styles.notice} testID="alert-notice">
      <Pressable
        accessibilityRole="button"
        onPress={() => alerts.open(alert.id)}
        testID="open-alert"
        style={({ pressed }) => [styles.open, pressed && styles.pressed]}
      >
        <Orb level={alert.level} size={44}>
          <Icon name="whistle" size={24} tint={levelLook[alert.level].ink} />
        </Orb>
        <View style={styles.text}>
          <Txt style={styles.title} numberOfLines={2} maxFontSizeMultiplier={1.3}>
            {title}
          </Txt>
          <Txt kind="note" numberOfLines={1} maxFontSizeMultiplier={1.3}>
            {summary(t, item)}
          </Txt>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.alert.hide}
        onPress={() => alerts.hide(alert.id)}
        testID="hide-alert"
        hitSlop={8}
        style={({ pressed }) => [styles.close, pressed && styles.pressed]}
      >
        <Icon name="close" size={20} tint={color.dim} />
      </Pressable>
    </View>
  );
}

/** The same alert as a line in the community tab. */
export function AlertRow({ item }: { item: AlertItem }) {
  const t = useStrings();
  const { alerts } = useApp().services;
  const { alert } = item;
  return (
    <Pressable accessibilityRole="button" onPress={() => alerts.open(alert.id)} testID="alert-row">
      <Row
        icon="whistle"
        text={t.alert.title(alert.level, alert.friend_name)}
        note={summary(t, item)}
        strong
        end={<Icon name="next" size={20} tint={color.dim} />}
      />
    </Pressable>
  );
}

const summary = (t: ReturnType<typeof useStrings>, { alert, route }: AlertItem) =>
  [route && t.alert.where(route.towards, route.miles), t.alert.responded(alert.responder_count)]
    .filter(Boolean)
    .join(t.common.separator);

const styles = StyleSheet.create({
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 12,
    marginTop: 2,
    backgroundColor: color.raised,
    borderRadius: radius,
  },
  open: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  text: { flex: 1 },
  title: { fontWeight: '600', lineHeight: 22 },
  close: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
