import Svg, { Circle, Path } from 'react-native-svg';

const shapes = {
  whistle: (
    <>
      <Circle cx={9} cy={14} r={5.5} />
      <Circle cx={9} cy={14} r={1.7} />
      <Path d="M9 8.5h11.2a.8.8 0 0 1 .8.8v2.4a.8.8 0 0 1-.8.8h-5.9M11 5.4V3.6M14.4 5.8l.9-1.6M7.6 5.8l-.9-1.6" />
    </>
  ),
  hand: (
    <Path d="M7.5 12.500V6.200a1.400 1.400 0 0 1 2.800 0v4.600V4.400a1.400 1.400 0 0 1 2.800 0v6.400V5.400a1.400 1.400 0 0 1 2.800 0v6V8a1.400 1.400 0 0 1 2.800 0v6.200c0 4-2.500 6.800-6.300 6.800-3 0-4.600-1.300-6-3.700l-2.600-4.500c-.9-1.600 1.200-2.800 2.300-1.500z" />
  ),
  person: (
    <>
      <Circle cx={12} cy={7.5} r={3.6} />
      <Path d="M5 20c.4-4.200 3.200-6.400 7-6.400s6.600 2.200 7 6.400" />
    </>
  ),
  people: (
    <>
      <Circle cx={9} cy={8.5} r={3.4} />
      <Path d="M2.800 19.500c.4-3.600 2.800-5.600 6.200-5.600s5.800 2 6.200 5.600M15.600 5.400a3.300 3.300 0 0 1 0 6.200M17.600 14.400c2.100.7 3.400 2.500 3.600 5.100" />
    </>
  ),
  settings: (
    <>
      <Path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <Circle cx={15} cy={7} r={2} />
      <Circle cx={9} cy={17} r={2} />
    </>
  ),
  bell: <Path d="M6 10a6 6 0 0 1 12 0c0 5 2 6.500 2 6.500H4S6 15 6 10zM10 20h4" />,
  pin: (
    <>
      <Path d="M12 21s7-6.200 7-11.300A7 7 0 0 0 5 9.700C5 14.800 12 21 12 21z" />
      <Circle cx={12} cy={9.7} r={2.5} />
    </>
  ),
  check: <Path d="M5 12.500l4.500 4.500L19 7.500" />,
  lock: <Path d="M7 11V8a5 5 0 0 1 10 0v3M6 11h12a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1zM12 14.500v2.500" />,
  clock: (
    <>
      <Circle cx={12} cy={12} r={8.5} />
      <Path d="M12 7.500V12l3 2" />
    </>
  ),
  sound: <Path d="M4 10v4h3.500L12 18V6L7.500 10zM15.500 9a4.500 4.500 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11" />,
  info: (
    <>
      <Circle cx={12} cy={12} r={8.5} />
      <Path d="M12 11v5M12 8v.1" />
    </>
  ),
  alert: <Path d="M12 7v6.500M12 17v.1" />,
  delete: <Path d="M9 5.500h10a1.500 1.500 0 0 1 1.500 1.500v10a1.500 1.500 0 0 1-1.500 1.500H9L3 12zM11.500 9.500l5 5M16.500 9.500l-5 5" />,
  globe: (
    <>
      <Circle cx={12} cy={12} r={8.5} />
      <Path d="M3.5 12h17M12 3.500c5 5 5 12 0 17M12 3.500c-5 5-5 12 0 17" />
    </>
  ),
  close: <Path d="M6.5 6.500l11 11M17.500 6.500l-11 11" />,
  plus: <Path d="M12 5.500v13M5.500 12h13" />,
  minus: <Path d="M5.500 12h13" />,
  video: <Path d="M4.500 7h9A1.500 1.500 0 0 1 15 8.500v7a1.500 1.500 0 0 1-1.500 1.500h-9A1.500 1.500 0 0 1 3 15.500v-7A1.500 1.500 0 0 1 4.500 7zM15 11l6-3.500v9L15 13" />,
  shield: <Path d="M12 3.500l7 2.500v5.500c0 4.500-3 7.500-7 9-4-1.500-7-4.500-7-9V6z" />,
  addPerson: (
    <>
      <Circle cx={9.500} cy={8} r={3.500} />
      <Path d="M3 19.500c.4-3.900 3-6 6.500-6 1.700 0 3.200.5 4.300 1.400M18 13.500v6M15 16.500h6" />
    </>
  ),
  qr: <Path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.500v2.500M20 14v3M14 20h2.500M20 20h-.1" />,
  keypad: <Path d="M4 6.500h16v11H4zM7.500 10.200h.1M12 10.200h.1M16.500 10.200h.1M8.500 14h7" />,
  contacts: (
    <>
      <Path d="M6.500 3.500h11a1.500 1.500 0 0 1 1.500 1.500v14a1.500 1.500 0 0 1-1.500 1.500h-11A1.500 1.500 0 0 1 5 19V5a1.500 1.500 0 0 1 1.500-1.500zM3.500 8.500h3M3.500 15.500h3M8.800 17c.3-2 1.600-3 3.200-3s2.900 1 3.200 3" />
      <Circle cx={12} cy={9.700} r={2.200} />
    </>
  ),
  phone: <Path d="M6.500 3.500h3l1.500 4-2 1.500a11 11 0 0 0 6 6l1.500-2 4 1.500v3a2 2 0 0 1-2.200 2A16.500 16.500 0 0 1 4.500 5.700a2 2 0 0 1 2-2.200z" />,
  share: <Path d="M12 14.500V3.500M8.500 7L12 3.500 15.500 7M7.500 10.500H5v10h14v-10h-2.500" />,
  next: <Path d="M9.500 6l6 6-6 6" />,
};

export type IconName = keyof typeof shapes;

/** Decoration next to a label, so screen readers skip it. */
export function Icon({ name, size = 24, tint, weight = 1.7 }: { name: IconName; size?: number; tint: string; weight?: number }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={tint}
      strokeWidth={weight}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {shapes[name]}
    </Svg>
  );
}
