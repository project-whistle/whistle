import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import type { Route } from '../core/geo';
import { directions, type Approach, type Direction, type Level } from '../domain/types';
import { useStrings } from '../i18n';
import { Icon } from './Icon';
import { Orb, Waves } from './Orb';
import { color, levelLook } from './theme';

/**
 * How far out a distance is drawn, from 0 (next to me) to 1 (edge). The scale is fixed. If it
 * followed the growing notification range, people would seem to come closer while standing still.
 */
const reach = (miles: number) => (miles <= 1 ? 0.6 * miles : Math.min(0.9, 0.6 + (0.3 * (miles - 1)) / 4));

const MARK = 34;
const ME = 54;

type Scale = { middle: number; radius: (at: number) => number };

/** Rough directions only. The text next to it says the same, so screen readers skip it. */
function Dial({
  size,
  level,
  center,
  waves,
  children,
}: {
  size: number;
  level: Level;
  center: ReactNode;
  waves?: ReactNode;
  children: (scale: Scale) => ReactNode;
}) {
  const t = useStrings();
  const middle = size / 2;
  const edge = middle - 22;
  // Nobody is drawn on top of me, however near they are.
  const nearest = (ME + MARK) / 2 + 4;
  const radius = (at: number) => nearest + (edge - nearest) * at;
  return (
    <View
      // East stays on the right in languages that read from right to left.
      style={{ width: size, height: size, direction: 'ltr', alignSelf: 'center' }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="glow">
            <Stop offset="0" stopColor={levelLook[level].body} stopOpacity={0.3} />
            <Stop offset="1" stopColor={levelLook[level].body} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={middle} cy={middle} r={edge * 0.8} fill="url(#glow)" />
        {[reach(0.5), reach(1), 1].map((at) => (
          <Circle key={at} cx={middle} cy={middle} r={radius(at)} fill="none" stroke={color.line} strokeWidth={1} />
        ))}
      </Svg>
      {waves}
      <Compass text={t.radar.north} style={styles.north} />
      <Compass text={t.radar.south} style={styles.south} />
      <Compass text={t.radar.east} style={styles.east} />
      <Compass text={t.radar.west} style={styles.west} />
      <View style={[StyleSheet.absoluteFill, styles.center]}>{center}</View>
      {children({ middle, radius })}
    </View>
  );
}

const spot = ({ middle, radius }: Scale, direction: Direction, miles: number, size: number, sideways = 0) => {
  const out = radius(reach(miles));
  const angle = (directions.indexOf(direction) * Math.PI) / 4 + sideways / out;
  return { left: middle + out * Math.sin(angle) - size / 2, top: middle - out * Math.cos(angle) - size / 2 };
};

/** Who is coming to me. */
export function Radar({
  level,
  approach,
  calling,
  size,
}: {
  level: Level;
  approach: Approach[];
  /** Waves go out only while somebody can be notified. */
  calling: boolean;
  size: number;
}) {
  const t = useStrings();
  return (
    <Dial
      size={size}
      level={level}
      waves={calling ? <Waves level={level} from={ME} to={size - 44} /> : null}
      center={
        <Orb level={level} size={ME}>
          <Text allowFontScaling={false} style={[styles.me, { color: levelLook[level].ink }]}>
            {t.radar.me}
          </Text>
        </Orb>
      }
    >
      {(scale) =>
        approach.flatMap((group) => {
          // Up to three figures side by side, then a number.
          const figures = group.count <= 3 ? group.count : 1;
          return Array.from({ length: figures }, (_, i) => (
            <View
              key={`${group.from}${i}`}
              style={[
                styles.mark,
                styles.center,
                { backgroundColor: level === 'help_now' ? levelLook.need_help.body : color.text },
                spot(scale, group.from, group.distance_mi, MARK, (i - (figures - 1) / 2) * (MARK + 2)),
              ]}
            >
              {group.count <= 3 ? (
                <Icon name="person" size={19} tint={color.ink} weight={1.9} />
              ) : (
                <Text allowFontScaling={false} style={styles.count}>
                  {group.count}
                </Text>
              )}
            </View>
          ));
        })
      }
    </Dial>
  );
}

const TARGET = 44;
const AREA = 92;

/** Where the person who needs help is, seen from me. A wide patch means "somewhere around here". */
export function TargetRadar({
  level,
  route,
  exact,
  size,
}: {
  level: Level;
  route: Route | null;
  exact: boolean;
  size: number;
}) {
  const t = useStrings();
  return (
    <Dial
      size={size}
      level={level}
      center={
        <View style={[styles.self, styles.center]}>
          <Text allowFontScaling={false} style={[styles.me, { color: color.night }]}>
            {t.radar.me}
          </Text>
        </View>
      }
    >
      {(scale) =>
        route === null ? null : exact ? (
          <View style={[styles.place, spot(scale, route.towards, route.miles, TARGET)]}>
            <Orb level={level} size={TARGET}>
              <Icon name="whistle" size={24} tint={levelLook[level].ink} />
            </Orb>
          </View>
        ) : (
          <View
            style={[
              styles.place,
              styles.area,
              { borderColor: levelLook[level].body },
              spot(scale, route.towards, route.miles, AREA),
            ]}
          >
            <View style={[StyleSheet.absoluteFill, { backgroundColor: levelLook[level].body, opacity: 0.25 }]} />
          </View>
        )
      }
    </Dial>
  );
}

const Compass = ({ text, style }: { text: string; style: object }) => (
  <Text allowFontScaling={false} style={[styles.compass, style]}>
    {text}
  </Text>
);

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  me: { fontSize: 15, fontWeight: '600' },
  self: { width: ME, height: ME, borderRadius: ME / 2, backgroundColor: color.text },
  mark: { position: 'absolute', width: MARK, height: MARK, borderRadius: MARK / 2 },
  place: { position: 'absolute' },
  area: { width: AREA, height: AREA, borderRadius: AREA / 2, borderWidth: 1.5, borderStyle: 'dashed', overflow: 'hidden' },
  count: { color: color.ink, fontSize: 16, fontWeight: '700' },
  compass: { position: 'absolute', color: color.dim, fontSize: 12, lineHeight: 18, width: 20, textAlign: 'center' },
  north: { top: 0, left: '50%', marginLeft: -10 },
  south: { bottom: 0, left: '50%', marginLeft: -10 },
  east: { right: 0, top: '50%', marginTop: -9 },
  west: { left: 0, top: '50%', marginTop: -9 },
});
