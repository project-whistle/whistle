import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type TextProps,
} from 'react-native';
import type { Level } from '../domain/types';
import { color, radius, space, touch } from './theme';

type Kind = 'title' | 'heading' | 'body' | 'note';

export function Txt({ kind = 'body', style, ...props }: TextProps & { kind?: Kind }) {
  return (
    <Text
      accessibilityRole={kind === 'title' ? 'header' : undefined}
      maxFontSizeMultiplier={kind === 'title' ? 1.4 : undefined}
      style={[styles[kind], style]}
      {...props}
    />
  );
}

export function Button({
  label,
  onPress,
  look = 'silver',
  disabled,
  testID,
}: {
  label: string;
  onPress: () => void;
  look?: 'silver' | 'outline' | 'ink';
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
      style={({ pressed }) => [styles.button, buttonLook[look], (pressed || disabled) && styles.faded]}
    >
      <Text maxFontSizeMultiplier={1.5} style={[styles.buttonText, { color: look === 'silver' ? color.ink : color.silver }]}>{label}</Text>
    </Pressable>
  );
}

/** Scrolls when large text needs it. `footer` stays at the thumb. */
export function Page({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <View style={styles.page}>
      <ScrollView contentContainerStyle={styles.pageContent} alwaysBounceVertical={false}>
        {children}
      </ScrollView>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </View>
  );
}

/**
 * The rhythm of the whistle, drawn: short blasts for "I need help", one unbroken blast for
 * "Help me now". It tells the two levels apart without relying on colour.
 */
export function Rhythm({ level, tint, live }: { level: Level; tint: string; live?: boolean }) {
  const [pulse] = useState(() => new Animated.Value(1));
  const still = useReducedMotion();
  useEffect(() => {
    if (!live || still) return;
    const step = (toValue: number) =>
      Animated.timing(pulse, { toValue, duration: level === 'help_now' ? 280 : 650, useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([step(0.25), step(1)]));
    loop.start();
    return () => {
      loop.stop();
      pulse.setValue(1);
    };
  }, [live, still, level, pulse]);
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.rhythm, { opacity: live ? pulse : 1 }]}
    >
      {(level === 'help_now' ? [0] : [0, 1, 2, 3, 4]).map((blast) => (
        <View key={blast} style={[styles.blast, { backgroundColor: tint }]} />
      ))}
    </Animated.View>
  );
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduced);
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => listener.remove();
  }, []);
  return reduced;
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
  title: { color: color.silver, fontSize: 30, lineHeight: 38, fontWeight: '800' },
  heading: { color: color.silver, fontSize: 19, lineHeight: 26, fontWeight: '700' },
  body: { color: color.silver, fontSize: 17, lineHeight: 25 },
  note: { color: color.dim, fontSize: 15, lineHeight: 22 },
  button: {
    minHeight: touch,
    borderRadius: radius,
    paddingHorizontal: space.l,
    paddingVertical: space.m,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontSize: 19, fontWeight: '700', textAlign: 'center' },
  faded: { opacity: 0.6 },
  page: { flex: 1 },
  pageContent: {
    flexGrow: 1,
    padding: space.l,
    gap: space.m,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  footer: {
    paddingHorizontal: space.l,
    paddingVertical: space.m,
    gap: space.s,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  rhythm: { flexDirection: 'row', gap: 10, height: 12 },
  blast: { flex: 1, borderRadius: 3 },
});

const buttonLook = StyleSheet.create({
  silver: { backgroundColor: color.silver },
  outline: { borderWidth: 2, borderColor: color.line },
  ink: { backgroundColor: color.ink },
});
