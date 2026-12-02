import { StyleSheet, View } from 'react-native';

import { colors, radius, type Tone } from './theme';

/** Barra de avance 0–1 (docs/pantallas.md §2). */
export function ProgressBar({
  value,
  tone,
  height = 6,
  label,
}: {
  value: number;
  tone?: Exclude<Tone, 'neutral'>;
  height?: 6 | 8;
  /** para el lector de pantalla */
  label?: string;
}) {
  const clamped = Math.min(Math.max(value, 0), 1);
  return (
    <View
      style={[styles.track, { height }]}
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}>
      <View
        style={[
          styles.fill,
          { width: `${clamped * 100}%`, backgroundColor: tone ? colors[tone].fg : colors.accent },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { backgroundColor: colors.border, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill },
});
