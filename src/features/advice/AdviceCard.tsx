import { StyleSheet, Text, View } from 'react-native';

import type { AdviceRow } from '@/data/repositories';
import { TextButton } from '@/ui/Button';
import { Badge } from '@/ui/Badge';
import { Card } from '@/ui/Card';
import { colors, space, typography, type Tone } from '@/ui/theme';

import { adviceTitle, SEVERITY_LABEL } from './labels';

const TONE: Record<AdviceRow['severity'], Tone> = { alta: 'danger', media: 'warning', baja: 'neutral' };

/** Consejo con badge de severidad, título, mensaje y acciones (pantallas.md §2). */
export function AdviceCard({
  advice,
  isNew,
  onDismiss,
}: {
  advice: AdviceRow;
  /** badge "NUEVO · {severidad}" del resumen del cierre */
  isNew?: boolean;
  onDismiss?: () => void;
}) {
  const severity = SEVERITY_LABEL[advice.severity];
  return (
    <Card>
      <View style={styles.header}>
        <Badge tone={TONE[advice.severity]} label={isNew ? `Nuevo · ${severity}` : severity} />
        <Text style={styles.title} accessibilityRole="header">
          {adviceTitle(advice)}
        </Text>
      </View>
      <Text style={styles.body}>{advice.message}</Text>
      {onDismiss ? <TextButton label="Descartar" onPress={onDismiss} /> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { gap: space.sm },
  title: { ...typography.cardTitle, color: colors.text },
  body: { ...typography.body, color: colors.textBody },
});
