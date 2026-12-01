import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { colors, radius, space, typography } from './theme';

type Variant = 'default' | 'danger' | 'warning' | 'success';

const variantStyle: Record<Variant, ViewStyle> = {
  default: { backgroundColor: colors.surface, borderColor: colors.border },
  danger: { backgroundColor: colors.danger.bg, borderColor: colors.danger.border },
  warning: { backgroundColor: colors.warning.bg, borderColor: colors.warning.border },
  success: { backgroundColor: colors.success.bg, borderColor: colors.success.border },
};

export function Card({
  children,
  variant = 'default',
  padded = true,
}: {
  children: ReactNode;
  variant?: Variant;
  padded?: boolean;
}) {
  return <View style={[styles.card, variantStyle[variant], padded && styles.padded]}>{children}</View>;
}

/** Encabezado de grupo en mayúsculas (CUENTAS, DEUDAS). */
export function SectionLabel({ children }: { children: string }) {
  return (
    <Text style={styles.overline} accessibilityRole="header">
      {children}
    </Text>
  );
}

/** Texto de ayuda o de estado vacío. */
export function Hint({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'danger' }) {
  return <Text style={[styles.hint, tone === 'danger' && styles.danger]}>{children}</Text>;
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.card, overflow: 'hidden' },
  padded: { padding: space.lg, gap: space.md },
  overline: { ...typography.overline, color: colors.textMuted, marginBottom: -space.sm },
  hint: { ...typography.caption, color: colors.textMuted },
  danger: { color: colors.danger.fg },
});
