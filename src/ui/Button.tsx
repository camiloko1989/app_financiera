import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radius, touch } from './theme';

type Props = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  accessibilityHint?: string;
};

export function PrimaryButton({ label, onPress, disabled, accessibilityHint, icon }: Props & { icon?: ReactNode }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [
        styles.primary,
        pressed && { backgroundColor: colors.accentPressed },
        disabled && styles.disabled,
      ]}>
      <View style={styles.primaryContent}>
        {icon}
        <Text style={styles.primaryText}>{label}</Text>
      </View>
    </Pressable>
  );
}

export function SecondaryButton({ label, onPress, disabled, tone = 'accent' }: Props & { tone?: 'accent' | 'danger' }) {
  const color = tone === 'danger' ? colors.danger.fg : colors.accent;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.secondary, pressed && { backgroundColor: colors.divider }, disabled && styles.disabled]}>
      <Text style={[styles.secondaryText, { color }]}>{label}</Text>
    </Pressable>
  );
}

/** Acción de texto (links "Saltar", "+ Agregar"). */
export function TextButton({ label, onPress, tone = 'accent' }: Props & { tone?: 'accent' | 'danger' }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" hitSlop={8} style={styles.text}>
      <Text style={[styles.textLabel, { color: tone === 'danger' ? colors.danger.fg : colors.accent }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  primary: {
    minHeight: touch.primaryButton,
    borderRadius: radius.card,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryContent: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  primaryText: { color: colors.onAccent, fontFamily: fonts.semibold, fontSize: 16 },
  secondary: {
    minHeight: touch.min,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  secondaryText: { fontFamily: fonts.semibold, fontSize: 15 },
  text: { minHeight: touch.min, justifyContent: 'center', alignSelf: 'flex-start' },
  textLabel: { fontFamily: fonts.semibold, fontSize: 15 },
  disabled: { opacity: 0.45 },
});
