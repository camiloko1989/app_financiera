// Metas (pantallas.md §4.5): avance de cada meta en orden de prioridad (M6).
import { useRouter } from 'expo-router';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { getGoals, moveGoal, type GoalsView } from '@/application/goals';
import { db } from '@/data/db';
import { useDbQuery } from '@/data/use-query';
import { formatDate } from '@/domain/dates';
import type { AccumulateProgress, GoalProgress, RecurringProgress } from '@/domain/goals';
import { formatDecimal, formatMoney, formatPercent } from '@/domain/money';
import { Badge } from '@/ui/Badge';
import { TextButton } from '@/ui/Button';
import { Card, Hint } from '@/ui/Card';
import { ProgressBar } from '@/ui/ProgressBar';
import { Screen } from '@/ui/Screen';
import { colors, radius, space, touch, typography, type Tone } from '@/ui/theme';

const cop = (amount: number, compact = false) => formatMoney({ amount, currency: 'COP' }, { compact });
const monthYear = (iso: string) => formatDate(iso, { day: false });

const ACCUMULATE_BADGE: Record<AccumulateProgress['status'], { tone: Tone; label: string }> = {
  bajo_minimo: { tone: 'danger', label: 'Bajo mínimo' },
  atrasada: { tone: 'warning', label: 'Atrasada' },
  en_camino: { tone: 'success', label: 'En camino' },
  cumplida: { tone: 'success', label: 'Cumplida' },
};
const RECURRING_BADGE: Record<RecurringProgress['status'], { tone: Tone; label: string }> = {
  pendiente: { tone: 'neutral', label: 'Pendiente' },
  cumplido: { tone: 'success', label: 'Cumplido' },
};

export default function MetasScreen() {
  const router = useRouter();
  const view = useDbQuery(getGoals);
  const [reordering, setReordering] = useState(false);
  const open = (id?: number) =>
    router.push(id ? { pathname: '/editar/meta', params: { id: String(id) } } : '/editar/meta');

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          Metas
        </Text>
        {view.goals.length > 1 ? (
          <TextButton label={reordering ? 'Listo' : 'Ordenar'} onPress={() => setReordering((r) => !r)} />
        ) : null}
        <TextButton label="+ Nueva" onPress={() => open()} />
      </View>
      <Text style={styles.intro}>El excedente de cada mes va primero a la meta 1 hasta cumplirla.</Text>

      {view.goals.length === 0 ? <Hint>Aún no tienes metas. Crea la primera con “+ Nueva”.</Hint> : null}

      {view.goals.map((p, i) => (
        <GoalCard
          key={p.goal.id}
          progress={p}
          position={i + 1}
          cushion={view.cushion}
          onPress={() => open(p.goal.id)}
          reorder={
            reordering
              ? {
                  up: i > 0 ? () => moveGoal(db, p.goal.id, -1) : undefined,
                  down: i < view.goals.length - 1 ? () => moveGoal(db, p.goal.id, 1) : undefined,
                }
              : undefined
          }
        />
      ))}
    </Screen>
  );
}

function GoalCard({
  progress: p,
  position,
  cushion,
  onPress,
  reorder,
}: {
  progress: GoalProgress;
  position: number;
  cushion: GoalsView['cushion'];
  onPress: () => void;
  reorder?: { up?: () => void; down?: () => void };
}) {
  const badge = p.kind === 'acumular' ? ACCUMULATE_BADGE[p.status] : RECURRING_BADGE[p.status];
  return (
    <Pressable
      onPress={reorder ? undefined : onPress}
      accessibilityRole={reorder ? undefined : 'button'}
      accessibilityHint={reorder ? undefined : 'Abre la meta para editarla'}
      style={({ pressed }) => [pressed && !reorder && styles.pressed]}>
      <Card>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle} numberOfLines={2}>
            {position} · {p.goal.name}
          </Text>
          <Badge tone={badge.tone} label={badge.label} />
        </View>
        {p.kind === 'acumular' ? <AccumulateBody p={p} cushion={cushion} /> : <RecurringBody p={p} />}
        {reorder ? (
          <View style={styles.reorder}>
            <MoveButton label={`Subir ${p.goal.name}`} onPress={reorder.up} icon="up" />
            <MoveButton label={`Bajar ${p.goal.name}`} onPress={reorder.down} icon="down" />
          </View>
        ) : null}
      </Card>
    </Pressable>
  );
}

function AccumulateBody({ p, cushion }: { p: AccumulateProgress; cushion: GoalsView['cushion'] }) {
  const tone = p.status === 'bajo_minimo' ? 'danger' : p.status === 'atrasada' ? 'warning' : 'success';
  const amounts = `${cop(p.progress, true)} de ${cop(p.target, true)}${p.goal.targetDate ? ` · ${monthYear(p.goal.targetDate)}` : ''}`;
  return (
    <>
      <Text style={styles.amounts}>{amounts}</Text>
      <ProgressBar value={p.fraction} tone={tone} height={8} label={`${p.goal.name}: ${formatPercent(p.fraction)}`} />
      <Text style={styles.detail}>{accumulateLine(p, cushion)}</Text>
    </>
  );
}

function accumulateLine(p: AccumulateProgress, cushion: GoalsView['cushion']): string {
  if (p.status === 'cumplida') return 'Meta cumplida.';
  const remaining = cop(Math.max(0, p.target - p.progress));
  if (p.goal.isEmergencyFund) {
    if (p.target === 0) return 'Registra tus gastos fijos para calcular el objetivo.';
    const months = cushion?.months != null ? ` · ${formatDecimal(cushion.months)} de ${cushion.minMonths} meses` : '';
    return `${formatPercent(p.fraction)}${months} · faltan ${remaining}`;
  }
  const monthly = p.goal.monthlyContribution;
  if (!monthly || !p.projectedDate) {
    return p.requiredMonthly
      ? `Sin aporte mensual: necesitas ${cop(Math.round(p.requiredMonthly))}/mes para llegar a tiempo.`
      : `Sin aporte mensual · faltan ${remaining}`;
  }
  const base = `Aportas ${cop(monthly)}/mes → llegas en ${monthYear(p.projectedDate)}`;
  if (p.status !== 'atrasada') return `${base}.`;
  const late = p.monthsLate === 1 ? '1 mes tarde' : `${p.monthsLate} meses tarde`;
  const needed = p.requiredMonthly ? ` Necesitas ${cop(Math.round(p.requiredMonthly))}/mes.` : '';
  return `${base} (${late}).${needed}`;
}

function RecurringBody({ p }: { p: RecurringProgress }) {
  return (
    <>
      <Text style={styles.amounts}>{cop(p.monthly)} cada mes · aporte recurrente</Text>
      <Text style={styles.detail}>
        Este mes: {cop(p.contributed)} de {cop(p.monthly)}
        {p.completionRate !== null ? ` · cumplido en ${formatPercent(p.completionRate)} de los cierres` : ''}
      </Text>
    </>
  );
}

function MoveButton({ label, onPress, icon }: { label: string; onPress?: () => void; icon: 'up' | 'down' }) {
  const Icon = icon === 'up' ? ChevronUp : ChevronDown;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !onPress }}
      style={[styles.move, !onPress && styles.moveDisabled]}>
      <Icon color={colors.accent} size={22} strokeWidth={2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  title: { ...typography.title, color: colors.text, flex: 1 },
  intro: { ...typography.body, color: colors.textMuted, marginTop: -space.sm },
  pressed: { opacity: 0.7 },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  cardTitle: { ...typography.cardTitle, color: colors.text, flex: 1 },
  amounts: { ...typography.label, color: colors.text, fontVariant: ['tabular-nums'] },
  detail: { ...typography.caption, color: colors.textMuted },
  reorder: { flexDirection: 'row', gap: space.sm, justifyContent: 'flex-end' },
  move: {
    width: touch.min,
    height: touch.min,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moveDisabled: { opacity: 0.35 },
});
