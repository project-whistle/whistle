import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { toQR } from 'toqr';

/** Black on white with a wide rim, whatever the theme, so that every camera can read it. */
export function QrCode({ value, size, label }: { value: string; size: number; label: string }) {
  const dots = toQR(value);
  const width = Math.sqrt(dots.length);
  let path = '';
  dots.forEach((dark, i) => {
    if (dark) path += `M${i % width} ${Math.floor(i / width)}h1v1h-1z`;
  });
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      testID="qr-code"
      style={{ alignSelf: 'center', backgroundColor: '#FFFFFF', borderRadius: 16 }}
    >
      <Svg width={size} height={size} viewBox={`-4 -4 ${width + 8} ${width + 8}`}>
        <Path d={path} fill="#000000" />
      </Svg>
    </View>
  );
}
