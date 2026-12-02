import { StyleSheet, View } from 'react-native';

import { colors, radius } from './theme';

/** Colores de cada parte, en orden: el primero es el miembro principal. */
export const SPLIT_COLORS = [colors.accent, colors.secondarySplit, '#C7D2FE', '#E0E7FF'] as const;

export const splitColor = (index: number) => SPLIT_COLORS[index % SPLIT_COLORS.length];

/** Barra de reparto (pantallas.md §2): una parte por miembro, proporcional a su valor. */
export function SplitBar({ parts, label }: { parts: { value: number; color: string }[]; label: string }) {
  const total = parts.reduce((s, p) => s + Math.max(0, p.value), 0);
  return (
    <View style={styles.track} accessible accessibilityRole="image" accessibilityLabel={label}>
      {total > 0
        ? parts.map((p, i) =>
            p.value > 0 ? <View key={i} style={{ flex: p.value / total, backgroundColor: p.color }} /> : null,
          )
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 12,
    flexDirection: 'row',
    gap: 2,
    borderRadius: radius.pill,
    overflow: 'hidden',
    backgroundColor: colors.border,
  },
});
