import { useEffect, useId, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import type { Level } from '../domain/types';
import { useReducedMotion } from './parts';
import { color, levelLook } from './theme';

/** The lit ball both big buttons are made of. It also stands for "me" on the radar. */
export function Orb({
  level,
  size,
  halo = 0,
  children,
}: {
  level: Level;
  size: number;
  /** Width of the glow around it. */
  halo?: number;
  children?: ReactNode;
}) {
  const id = useId();
  const { light, body, shade } = levelLook[level];
  // Whole points, so that the edge of the glow is not cut off.
  const full = Math.ceil(size + halo * 2);
  const middle = full / 2;
  return (
    <View style={[styles.center, { width: full, height: full }]}>
      <Svg width={full} height={full} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id={id} cx="35%" cy="22%" r="85%">
            <Stop offset="0" stopColor={light} />
            <Stop offset="0.52" stopColor={body} />
            <Stop offset="1" stopColor={shade} />
          </RadialGradient>
        </Defs>
        {halo ? <Circle cx={middle} cy={middle} r={middle - 1} fill={body} opacity={0.06} /> : null}
        {halo ? <Circle cx={middle} cy={middle} r={size / 2 + halo * 0.52} fill={body} opacity={0.13} /> : null}
        <Circle cx={middle} cy={middle} r={size / 2} fill={`url(#${id})`} />
      </Svg>
      {children}
    </View>
  );
}

/** Sound waves leaving the centre. Still for people who turned motion off. */
export function Waves({ level, from, to }: { level: Level; from: number; to: number }) {
  const still = useReducedMotion();
  const [phase] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(
      Animated.timing(phase, {
        toValue: 1,
        duration: level === 'help_now' ? 1_900 : 3_200,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [phase, still, level]);
  if (still) return null;
  const { body } = levelLook[level];
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}>
      {[0, 1 / 3, 2 / 3].map((shift) => {
        const wave = Animated.modulo(Animated.add(phase, shift), 1);
        return (
          <Animated.View
            key={shift}
            style={{
              position: 'absolute',
              width: to,
              height: to,
              borderRadius: to / 2,
              borderWidth: 1.5,
              borderColor: body,
              opacity: wave.interpolate({ inputRange: [0, 0.1, 1], outputRange: [0, 0.6, 0] }),
              transform: [{ scale: wave.interpolate({ inputRange: [0, 1], outputRange: [from / to, 1] }) }],
            }}
          />
        );
      })}
    </View>
  );
}

/** Night sky with a warm light below the edge of the screen. */
export function Backdrop() {
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" pointerEvents="none">
      <Defs>
        <RadialGradient id="ember" cx="50%" cy="104%" rx="105%" ry="58%">
          <Stop offset="0" stopColor={color.ember} />
          <Stop offset="1" stopColor={color.night} />
        </RadialGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#ember)" />
    </Svg>
  );
}

const styles = StyleSheet.create({ center: { alignItems: 'center', justifyContent: 'center' } });
