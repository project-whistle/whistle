import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';
import { useStrings } from '../i18n';
import { Icon, type IconName } from './Icon';
import { Badge, Button, Txt } from './parts';
import { color, levelLook, radius, space, touch } from './theme';

export const BackButton = ({ onPress }: { onPress: () => void }) => {
  const t = useStrings();
  return <Button look="quiet" label={t.common.back} onPress={onPress} testID="back" />;
};

/** One of several. */
export function Choices<T extends string>({
  options,
  value,
  onChange,
  disabled,
  testID,
}: {
  options: { value: T; label: string; note?: string }[];
  value: T | null;
  onChange: (value: T) => void;
  disabled?: boolean;
  /** Followed by `-` and the value. */
  testID: string;
}) {
  return (
    <View accessibilityRole="radiogroup">
      {options.map((option) => (
        <Pressable
          key={option.value}
          accessibilityRole="radio"
          accessibilityState={{ checked: option.value === value, disabled: !!disabled }}
          disabled={disabled}
          onPress={() => onChange(option.value)}
          testID={`${testID}-${option.value}`}
          style={({ pressed }) => [styles.option, pressed && styles.pressed]}
        >
          <View style={styles.grow}>
            <Txt style={[styles.label, option.value === value && styles.chosen]}>{option.label}</Txt>
            {option.note ? <Txt kind="note">{option.note}</Txt> : null}
          </View>
          <View style={styles.tick}>
            {option.value === value ? <Icon name="check" tint={color.text} /> : null}
          </View>
        </Pressable>
      ))}
    </View>
  );
}

export function ToggleRow({
  icon,
  label,
  note,
  value,
  onChange,
  disabled,
  testID,
}: {
  icon: IconName;
  label: string;
  note?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  testID: string;
}) {
  return (
    <View style={styles.toggle}>
      <Badge icon={icon} />
      <View style={styles.grow}>
        <Txt style={styles.chosen}>{label}</Txt>
        {note ? <Txt kind="note">{note}</Txt> : null}
      </View>
      <Switch
        accessibilityLabel={label}
        accessibilityHint={note}
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        testID={testID}
        trackColor={{ true: levelLook.need_help.shade, false: color.line }}
        thumbColor={color.text}
        ios_backgroundColor={color.line}
      />
    </View>
  );
}

/** Goes up and down in fixed steps. */
export function Stepper({
  value,
  shown,
  step,
  min,
  max,
  onChange,
  disabled,
  labels,
  testID,
}: {
  value: number;
  shown: string;
  step: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  labels: { less: string; more: string };
  testID: string;
}) {
  const button = (next: number, icon: IconName, label: string, id: string) => {
    const off = !!disabled || next < min || next > max;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: off }}
        disabled={off}
        onPress={() => onChange(next)}
        testID={`${testID}-${id}`}
        style={({ pressed }) => [styles.step, (pressed || off) && styles.pressed]}
      >
        <Icon name={icon} tint={color.text} />
      </Pressable>
    );
  };
  return (
    <View style={styles.stepper}>
      {button(value - step, 'minus', labels.less, 'less')}
      <Txt kind="heading" center style={styles.grow} accessibilityLiveRegion="polite">
        {shown}
      </Txt>
      {button(value + step, 'plus', labels.more, 'more')}
    </View>
  );
}

export function TextField({
  label,
  value,
  onChange,
  onSubmit,
  hint,
  autoFocus,
  keyboard,
  testID,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit?: () => void;
  /** Shown while the field is empty. */
  hint?: string;
  autoFocus?: boolean;
  keyboard?: 'phone-pad';
  testID: string;
}) {
  return (
    <TextInput
      keyboardType={keyboard}
      accessibilityLabel={label}
      placeholder={hint}
      placeholderTextColor={color.dim}
      value={value}
      onChangeText={onChange}
      onSubmitEditing={onSubmit}
      maxFontSizeMultiplier={2}
      autoFocus={autoFocus}
      autoCorrect={false}
      autoComplete="off"
      autoCapitalize="none"
      keyboardAppearance="dark"
      // iOS would add an English "Done" above a phone pad. The page has its own button.
      returnKeyType={keyboard ? undefined : 'done'}
      selectionColor={levelLook.need_help.body}
      testID={testID}
      style={styles.field}
    />
  );
}

/** Asks once more on the button itself. The question goes away after a few seconds. */
export function ConfirmButton({
  label,
  question,
  onConfirm,
  disabled,
  testID,
}: {
  label: string;
  question: string;
  onConfirm: () => void;
  disabled?: boolean;
  testID: string;
}) {
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!asking) return;
    const timer = setTimeout(() => setAsking(false), 6_000);
    return () => clearTimeout(timer);
  }, [asking]);
  return (
    <Button
      look={asking ? 'main' : 'quiet'}
      label={asking ? question : label}
      disabled={disabled}
      testID={asking ? `${testID}-confirm` : testID}
      onPress={() => {
        setAsking(!asking);
        if (asking) onConfirm();
      }}
    />
  );
}

/** A result that must not be missed. */
export const Message = ({ text, testID }: { text: string; testID?: string }) => (
  <View style={styles.message} accessible accessibilityLiveRegion="polite" testID={testID}>
    <Txt style={styles.messageText}>{text}</Txt>
  </View>
);

const styles = StyleSheet.create({
  grow: { flex: 1 },
  pressed: { opacity: 0.45 },
  option: { minHeight: touch, flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: space.s, paddingVertical: 6 },
  label: { fontSize: 17, lineHeight: 25 },
  chosen: { fontWeight: '600' },
  tick: { width: 24 },
  toggle: { minHeight: touch, flexDirection: 'row', alignItems: 'center', gap: 14 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  step: {
    width: touch,
    height: touch,
    borderRadius: touch / 2,
    backgroundColor: color.key,
    alignItems: 'center',
    justifyContent: 'center',
  },
  field: {
    minHeight: touch,
    borderRadius: radius,
    borderWidth: 1.5,
    borderColor: color.line,
    backgroundColor: color.panel,
    color: color.text,
    fontSize: 19,
    paddingHorizontal: space.m,
    paddingVertical: 12,
  },
  message: { backgroundColor: color.text, borderRadius: radius, paddingVertical: 14, paddingHorizontal: 18 },
  messageText: { color: color.night, fontWeight: '600', textAlign: 'center' },
});
