import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { directions, type Approach, type Level } from '../domain/types';
import { useStrings } from '../i18n';
import { Icon } from './Icon';
import { Orb, Waves } from './Orb';
import { color, levelLook } from './theme';

/**
 * How far out a distance is drawn, from 0 (next to me) to 1 (edge). The scale is fixed. If it followed
 * the growing notification range, people would seem to come closer while standing still.
 */
const reach = (miles: number) =>
  miles <= 1 ? 0.6 * miles : Math.min(0.9, 0.6 + (0.3 * (miles - 1)) / 4);

const MARK = 34;
const ME = 54;

/** Rough directions only. The list below it says the same in words, so screen readers skip it. */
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
      {calling ? <Waves level={level} from={ME} to={edge * 2} /> : null}
      <Compass text={t.radar.north} style={styles.north} />
      <Compass text={t.radar.south} style={styles.south} />
      <Compass text={t.radar.east} style={styles.east} />
      <Compass text={t.radar.west} style={styles.west} />
      <View style={[StyleSheet.absoluteFill, styles.center]}>
        <Orb level={level} size={ME}>
          <Text allowFontScaling={false} style={[styles.me, { color: levelLook[level].ink }]}>
            {t.radar.me}
          </Text>
        </Orb>
      </View>
      {approach.flatMap((group) => {
        const angle = (directions.indexOf(group.from) * Math.PI) / 4;
        const out = radius(reach(group.distance_mi));
        // Up to three figures side by side, then a number.
        const figures = group.count <= 3 ? group.count : 1;
        return Array.from({ length: figures }, (_, i) => {
          const turn = angle + ((i - (figures - 1) / 2) * (MARK + 2)) / out;
          return (
            <View
              key={`${group.from}${i}`}
              style={[
                styles.mark,
                styles.center,
                { backgroundColor: level === 'help_now' ? levelLook.need_help.body : color.text },
                { left: middle + out * Math.sin(turn) - MARK / 2, top: middle - out * Math.cos(turn) - MARK / 2 },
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
          );
        });
      })}
    </View>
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
  mark: { position: 'absolute', width: MARK, height: MARK, borderRadius: MARK / 2 },
  count: { color: color.ink, fontSize: 16, fontWeight: '700' },
  compass: { position: 'absolute', color: color.dim, fontSize: 12, lineHeight: 18, width: 20, textAlign: 'center' },
  north: { top: 0, left: '50%', marginLeft: -10 },
  south: { bottom: 0, left: '50%', marginLeft: -10 },
  east: { right: 0, top: '50%', marginTop: -9 },
  west: { left: 0, top: '50%', marginTop: -9 },
});
