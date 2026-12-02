import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, space, typography, type Tone } from './theme';

/** Mini-tarjeta de Inicio (pantallas.md §2): fondo `bg` o el del tono. */
export function MetricTile({
  label,
  value,
  detail,
  tone,
  accessibilityLabel,
}: {
  label: string;
  value: string;
  /** línea pequeña bajo el valor */
  detail?: string;
  tone?: Exclude<Tone, 'neutral'>;
  /** monto sin abreviar para el lector de pantalla */
  accessibilityLabel?: string;
}) {
  const c = tone ? colors[tone] : null;
  return (
    <View
      style={[styles.tile, c && { backgroundColor: c.bg, borderColor: c.border }]}
      accessible
      accessibilityLabel={accessibilityLabel ?? `${label}: ${value}${detail ? `, ${detail}` : ''}`}>
      <Text style={[styles.label, c && { color: c.fg }]}>{label}</Text>
      <Text style={[styles.value, c && { color: c.fg }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {detail ? <Text style={[styles.detail, c && { color: c.fg }]}>{detail}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    flexBasis: '47%',
    flexGrow: 1,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: space.md,
    gap: 2,
  },
  label: { ...typography.label, color: colors.textMuted },
  value: { ...typography.metric, color: colors.text },
  detail: { ...typography.caption, color: colors.textMuted },
});
