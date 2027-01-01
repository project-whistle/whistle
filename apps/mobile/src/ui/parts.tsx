import { useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import {
  AccessibilityInfo,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type TextProps,
} from 'react-native';
import { Icon, type IconName } from './Icon';
import { color, radius, space, touch } from './theme';

type Kind = 'title' | 'heading' | 'body' | 'note';

export function Txt({ kind = 'body', center, style, ...props }: TextProps & { kind?: Kind; center?: boolean }) {
  return (
    <Text
      accessibilityRole={kind === 'title' ? 'header' : undefined}
      maxFontSizeMultiplier={kind === 'title' ? 1.4 : undefined}
      style={[styles[kind], center && styles.centerText, style]}
      {...props}
    />
  );
}

export function Button({
  label,
  onPress,
  look = 'main',
  icon,
  fill,
  disabled,
  testID,
}: {
  label: string;
  onPress: () => void;
  look?: 'main' | 'quiet';
  icon?: IconName;
  /** As tall as its neighbour, whose label may need two lines. */
  fill?: boolean;
  disabled?: boolean;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.button,
        fill && { flexGrow: 1 },
        { backgroundColor: look === 'main' ? color.text : color.key },
        (pressed || disabled) && styles.faded,
      ]}
    >
      {icon ? <Icon name={icon} size={22} tint={look === 'main' ? color.night : color.text} /> : null}
      <Text
        maxFontSizeMultiplier={1.5}
        style={[styles.buttonText, { color: look === 'main' ? color.night : color.text }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** How much of a view the keyboard covers. Measured, because the tab bar comes and goes with it. */
function useKeyboardOverlap(view: RefObject<ComponentRef<typeof View> | null>) {
  const [keyboardTop, setKeyboardTop] = useState<number | null>(null);
  const [overlap, setOverlap] = useState(0);
  const measure = useCallback(() => {
    if (keyboardTop === null) return setOverlap(0);
    view.current?.measureInWindow((_x, y, _width, height) => setOverlap(Math.max(0, y + height - keyboardTop)));
  }, [keyboardTop, view]);
  useEffect(measure, [measure]);
  useEffect(() => {
    const [show, hide] =
      Platform.OS === 'ios'
        ? (['keyboardWillShow', 'keyboardWillHide'] as const)
        : (['keyboardDidShow', 'keyboardDidHide'] as const);
    const listeners = [
      Keyboard.addListener(show, (event) => setKeyboardTop(event.endCoordinates.screenY)),
      Keyboard.addListener(hide, () => setKeyboardTop(null)),
    ];
    return () => listeners.forEach((listener) => listener.remove());
  }, []);
  return { overlap, measure };
}

/**
 * Scrolls when large text needs it. `footer` stays at the thumb, above the keyboard. On its side a
 * phone has little height, so there the footer stands next to the content.
 *
 * A component that shows one page after another needs a `key` on them. Otherwise the second one
 * starts where the first was scrolled to, and its title may be out of sight.
 */
export function Page({
  children,
  footer,
  notice,
  centered,
  roomToType,
}: {
  children: ReactNode;
  footer?: ReactNode;
  /** Stands above the buttons. Large text would push them off the screen, so there it scrolls instead. */
  notice?: ReactNode;
  centered?: boolean;
  /** Hides the footer while the keyboard is up, so that large text leaves room for the results. */
  roomToType?: boolean;
}) {
  const view = useRef<ComponentRef<typeof View>>(null);
  const { overlap, measure } = useKeyboardOverlap(view);
  const landscape = useLandscape();
  const scrollNotice = useWindowDimensions().fontScale > 1.4;
  return (
    <View
      ref={view}
      onLayout={measure}
      style={[styles.page, landscape && styles.pageWide, overlap > 0 && { paddingBottom: overlap }]}
    >
      <ScrollView
        contentContainerStyle={[styles.pageContent, centered && styles.pageCentered]}
        alwaysBounceVertical={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {children}
        {scrollNotice ? notice : null}
      </ScrollView>
      {footer && !(roomToType && overlap > 0) ? (
        <View style={[styles.footer, landscape && styles.footerWide]}>
          {scrollNotice ? null : notice}
          {footer}
        </View>
      ) : null}
    </View>
  );
}

export const Panel = ({ children }: { children: ReactNode }) => <View style={styles.panel}>{children}</View>;

/** One line in a panel: a round icon, a text and maybe a smaller second line. */
export function Row({
  icon,
  text,
  note,
  dim,
  strong,
  end,
}: {
  icon: IconName;
  text: string;
  note?: string;
  /** Not confirmed yet, or not real. */
  dim?: boolean;
  strong?: boolean;
  end?: ReactNode;
}) {
  return (
    <View style={styles.row} accessible={!end}>
      <Badge icon={icon} dim={dim} />
      <View style={styles.rowText}>
        <Txt style={[dim && { color: color.dim }, strong && styles.strong]}>{text}</Txt>
        {note ? <Txt kind="note">{note}</Txt> : null}
      </View>
      {end}
    </View>
  );
}

export function Badge({ icon, dim, size = 40 }: { icon: IconName; dim?: boolean; size?: number }) {
  return (
    <View style={[styles.badge, { width: size, height: size, borderRadius: size / 2 }]}>
      <Icon name={icon} size={size * 0.52} tint={dim ? color.dim : color.text} />
    </View>
  );
}

export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduced);
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => listener.remove();
  }, []);
  return reduced;
}

/** A panel line that opens another page. */
export function LinkRow({ onPress, testID, ...row }: { icon: IconName; text: string; note?: string; onPress: () => void; testID: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [styles.link, pressed && styles.faded]}
    >
      <Row {...row} strong end={<Icon name="next" size={20} tint={color.dim} />} />
    </Pressable>
  );
}

/** Reads a change aloud for VoiceOver and TalkBack. */
export function useAnnounce(message: string) {
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (last.current === message) return;
    last.current = message;
    AccessibilityInfo.announceForAccessibility(message);
  }, [message]);
}

export function useLandscape() {
  const { width, height } = useWindowDimensions();
  return width > height;
}

const styles = StyleSheet.create({
  title: { color: color.text, fontSize: 28, lineHeight: 37, fontWeight: '600' },
  heading: { color: color.text, fontSize: 18, lineHeight: 25, fontWeight: '600' },
  body: { color: color.text, fontSize: 16, lineHeight: 24 },
  note: { color: color.dim, fontSize: 14, lineHeight: 21 },
  centerText: { textAlign: 'center' },
  strong: { fontWeight: '600' },
  button: {
    flexDirection: 'row',
    gap: space.s,
    minHeight: touch,
    borderRadius: touch / 2,
    paddingHorizontal: space.l,
    paddingVertical: space.m,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { flexShrink: 1, fontSize: 17, fontWeight: '600', textAlign: 'center' },
  faded: { opacity: 0.6 },
  page: { flex: 1 },
  pageWide: { flexDirection: 'row' },
  pageContent: {
    flexGrow: 1,
    padding: space.l,
    gap: space.m,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  pageCentered: { alignItems: 'center', justifyContent: 'center' },
  footer: {
    paddingHorizontal: space.l,
    paddingVertical: space.m,
    gap: 12,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  footerWide: { width: '36%', justifyContent: 'center' },
  panel: { backgroundColor: color.panel, borderRadius: radius, padding: space.m, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  rowText: { flex: 1 },
  link: { minHeight: touch, justifyContent: 'center' },
  badge: { backgroundColor: color.key, alignItems: 'center', justifyContent: 'center' },
});
