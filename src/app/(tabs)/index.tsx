// Inicio (pantallas.md §4.1): cómo estás y qué hacer.
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { Settings, ShoppingCart } from 'lucide-react-native';
import { useCallback } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeOut, LinearTransition } from 'react-native-reanimated';

import { refreshAdvice } from '@/application/advice';
import { getDashboard, type DashboardMetrics } from '@/application/dashboard';
import { db } from '@/data/db';
import { dismissAdvice } from '@/data/repositories';
import { useDbQuery } from '@/data/use-query';
import { formatDate } from '@/domain/dates';
import { formatDecimal, formatMoney } from '@/domain/money';
import { AdviceCard } from '@/features/advice/AdviceCard';
import { adviceAction } from '@/features/advice/labels';
import { useAdviceTexts } from '@/features/advice/use-advice-texts';
import { PrimaryButton, SecondaryButton } from '@/ui/Button';
import { Card, SectionLabel } from '@/ui/Card';
import { MetricTile } from '@/ui/MetricTile';
import { Screen } from '@/ui/Screen';
import { colors, space, touch, typography } from '@/ui/theme';

const cop = (amount: number, compact = false) => formatMoney({ amount, currency: 'COP' }, { compact });

export default function InicioScreen() {
  const router = useRouter();
  const dashboard = useDbQuery(getDashboard);
  const { metrics, advice, activeAdviceCount, missing, memberName } = dashboard;

  // Los consejos que dependen de fechas (CDT, provisiones) se recalculan una vez por semana.
  useFocusEffect(
    useCallback(() => {
      refreshAdvice(db);
    }, []),
  );
  // redacción con IA (fase 7): después de refrescar, porque los consejos nuevos llegan sin ella
  useAdviceTexts();

  const go = (href: string) => router.push(href as Href);

  return (
    <Screen>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.lastClose}>
            {metrics ? `Último cierre · ${formatDate(metrics.lastCloseDate)}` : 'Aún sin cierres'}
          </Text>
          <Text style={styles.hello} accessibilityRole="header">
            {memberName ? `Hola, ${memberName}` : 'Inicio'}
          </Text>
        </View>
        <SecondaryButton label="Hacer cierre" onPress={() => go('/cierre')} />
        <Pressable
          onPress={() => go('/ajustes')}
          accessibilityRole="button"
          accessibilityLabel="Ajustes"
          hitSlop={8}
          style={styles.gear}>
          <Settings color={colors.textMuted} size={22} strokeWidth={2} />
        </Pressable>
      </View>

      {metrics ? (
        <NetWorthCard metrics={metrics} />
      ) : (
        <Card>
          <Text style={styles.cardTitle}>Haz tu primer cierre para ver tu patrimonio</Text>
          <PrimaryButton label="Hacer cierre" onPress={() => go('/cierre')} />
        </Card>
      )}

      <PrimaryButton
        label="¿Lo compro?"
        icon={<ShoppingCart color={colors.onAccent} size={20} strokeWidth={2} />}
        onPress={() => go('/lo-compro')}
      />

      <View style={styles.sectionHeader}>
        <SectionLabel>Consejos</SectionLabel>
        {activeAdviceCount ? (
          <Text style={styles.count}>{activeAdviceCount === 1 ? '1 activo' : `${activeAdviceCount} activos`}</Text>
        ) : null}
      </View>

      {advice.length === 0 && metrics ? (
        <Card variant="success">
          <Text style={styles.cardTitle}>Todo en orden este mes</Text>
        </Card>
      ) : null}

      {advice.map((a) => {
        const action = adviceAction(a);
        return (
          <Animated.View key={a.id} exiting={FadeOut.duration(200)} layout={LinearTransition}>
            <AdviceCard
              advice={a}
              primary={action ? { label: action.label, onPress: () => go(action.href) } : undefined}
              onDismiss={() => dismissAdvice(db, a.id)}
            />
          </Animated.View>
        );
      })}

      {missing.map((m) => (
        <View key={m.missing} style={styles.blocked}>
          <Text style={styles.blockedText}>
            Completa {m.missing} para activar {m.ruleIds.length === 1 ? 'este análisis' : `${m.ruleIds.length} análisis`}.
          </Text>
        </View>
      ))}
    </Screen>
  );
}

function NetWorthCard({ metrics: m }: { metrics: DashboardMetrics }) {
  const delta = m.netWorthDelta;
  const cushionOk = m.cushionMonths !== null && m.cushionMonths >= m.emergencyMinMonths;
  return (
    <Card>
      <View style={styles.netWorth}>
        <Text style={styles.netWorthLabel}>Patrimonio neto</Text>
        <Text style={styles.netWorthValue} adjustsFontSizeToFit numberOfLines={1}>
          {cop(m.netWorth)}
        </Text>
        {delta !== null && delta !== 0 ? (
          <Text style={[styles.delta, { color: delta > 0 ? colors.success.fg : colors.danger.fg }]}>
            {delta > 0 ? '▲' : '▼'} {cop(Math.abs(delta))} vs. cierre anterior
          </Text>
        ) : null}
      </View>
      <View style={styles.tiles}>
        <MetricTile label="Disponible" value={cop(m.available, true)} accessibilityLabel={`Disponible: ${cop(m.available)}`} />
        <MetricTile
          label="Colchón"
          value={m.cushionMonths === null ? 'Sin dato' : `${formatDecimal(m.cushionMonths)} de ${m.emergencyMinMonths} m`}
          detail={m.cushionMonths === null ? 'Registra tus gastos' : undefined}
          tone={m.cushionMonths === null ? undefined : cushionOk ? 'success' : 'danger'}
        />
        <MetricTile label="Deudas" value={cop(m.debts, true)} accessibilityLabel={`Deudas: ${cop(m.debts)}`} />
        {m.usd ? (
          <MetricTile
            label="USD"
            value={formatMoney({ amount: m.usd.cents, currency: 'USD' })}
            detail={`TRM ${cop(Math.round(m.usd.trmCents / 100))}`}
          />
        ) : null}
      </View>
      <Text style={styles.nextClose}>Próximo cierre: {formatDate(m.nextCloseDate)}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  headerText: { flex: 1, gap: 2 },
  gear: { width: touch.min, height: touch.min, alignItems: 'center', justifyContent: 'center', marginRight: -space.sm },
  lastClose: { ...typography.caption, color: colors.textMuted },
  hello: { ...typography.title, color: colors.text },
  cardTitle: { ...typography.cardTitle, color: colors.text },
  netWorth: { gap: 2 },
  netWorthLabel: { ...typography.label, color: colors.textMuted },
  netWorthValue: { ...typography.display, color: colors.text },
  delta: { ...typography.label },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  nextClose: { ...typography.caption, color: colors.textMuted },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  // SectionLabel trae margen negativo abajo; aquí va alineado con el contador
  count: { ...typography.caption, color: colors.textMuted, marginBottom: -space.sm },
  blocked: { backgroundColor: colors.neutral.bg, borderRadius: 12, padding: space.md },
  blockedText: { ...typography.body, color: colors.neutral.fg },
});
