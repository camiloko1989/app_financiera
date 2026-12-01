import { ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, space, typography } from './theme';

type Props = {
  label: string;
  /** línea secundaria bajo la etiqueta */
  detail?: string;
  value?: string;
  onPress?: () => void;
  /** elemento a la derecha en vez de `value` (p. ej. un Switch) */
  right?: ReactNode;
  last?: boolean;
  accessibilityHint?: string;
};

/** Fila de lista o de Ajustes, mínimo 48 px (docs/pantallas.md §2). */
export function ListRow({ label, detail, value, onPress, right, last, accessibilityHint }: Props) {
  const content = (
    <>
      <View style={styles.texts}>
        <Text style={styles.label}>{label}</Text>
        {detail ? <Text style={styles.detail}>{detail}</Text> : null}
      </View>
      {right ?? (value ? <Text style={styles.value}>{value}</Text> : null)}
      {onPress ? <ChevronRight color={colors.textMuted} size={20} strokeWidth={2} /> : null}
    </>
  );
  const style = [styles.row, !last && styles.divider];
  if (!onPress) return <View style={style}>{content}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [...style, pressed && { backgroundColor: colors.divider }]}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 48,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    backgroundColor: colors.surface,
  },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  texts: { flex: 1, gap: 2 },
  label: { ...typography.cardTitle, color: colors.text },
  detail: { ...typography.caption, color: colors.textMuted },
  value: { ...typography.label, color: colors.textMuted, fontVariant: ['tabular-nums'], flexShrink: 1, textAlign: 'right' },
});
