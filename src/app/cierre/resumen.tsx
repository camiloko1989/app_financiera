import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { getMonthCloseSummary } from '@/application/month-close';
import { db } from '@/data/db';
import { createBigExpense, deleteBigExpense, getLatestSnapshot, type AppDb } from '@/data/repositories';
import { useDbQuery } from '@/data/use-query';
import { formatDate } from '@/domain/dates';
import { formatMoney, formatSignedMoney, parseMoneyInput } from '@/domain/money';
import { monthName } from '@/domain/month-close';
import { AdviceCard } from '@/features/advice/AdviceCard';
import { useAdviceTexts } from '@/features/advice/use-advice-texts';
import { useIdParam } from '@/features/setup/form-kit';
import { Badge } from '@/ui/Badge';
import { PrimaryButton, SecondaryButton, TextButton } from '@/ui/Button';
import { Card, Hint, SectionLabel } from '@/ui/Card';
import { MoneyField, TextField } from '@/ui/fields';
import { ProgressBar } from '@/ui/ProgressBar';
import { Screen } from '@/ui/Screen';
import { colors, space, typography } from '@/ui/theme';

const cop = (amount: number) => ({ amount: Math.round(amount), currency: 'COP' as const });

export default function ResumenScreen() {
  const router = useRouter();
  const idParam = useIdParam();
  const query = useCallback(
    (d: AppDb) => {
      const id = idParam ?? getLatestSnapshot(d)?.id;
      return id === undefined ? null : getMonthCloseSummary(d, id);
    },
    [idParam],
  );
  const summary = useDbQuery(query);
  const done = () => router.dismissTo('/');
  useAdviceTexts();

  if (!summary) {
    return (
      <Screen title="Resumen del cierre" onBack={done}>
        <Hint>No encontramos ese cierre.</Hint>
      </Screen>
    );
  }

  const { snapshot, previous, spending } = summary;
  const period = previous ? `${formatDate(previous.date)} → ${formatDate(snapshot.date)}` : formatDate(snapshot.date);

  return (
    <Screen
      title={`Resumen del cierre de ${monthName(snapshot.date)}`}
      subtitle={`Paso 2 de 2 · ${period}`}
      onBack={() => router.back()}
      footer={<PrimaryButton label="Listo, ir al inicio" onPress={done} />}>
      {spending ? (
        <>
          <SpendingCard
            inferred={spending.inferredSpending}
            budget={spending.budgetedSpending}
            deviation={spending.deviation}
          />
          <Card>
            <Text style={styles.cardTitle} accessibilityRole="header">
              Cómo lo calculamos
            </Text>
            <Line label="Ingresos del periodo" value={formatMoney(cop(spending.periodIncome))} />
            <Line label="Cambio en patrimonio" value={formatSignedMoney(cop(spending.netWorthDelta))} />
            <Line label="− Efecto del dólar" value={formatSignedMoney(cop(spending.fxEffect))} />
            <Line label="− Rendimiento de inversiones" value={formatSignedMoney(cop(spending.investmentReturn))} />
            <View style={styles.rule} />
            <Line label="Ahorro real" value={formatSignedMoney(cop(spending.realSavings))} strong />
            <Hint>
              Gasto = ingresos − ahorro real. Lo que cambia por el dólar o por el valor de tus acciones no cuenta como
              gasto ni como ahorro.
            </Hint>
          </Card>
          {(spending.deviation ?? 0) > 0 || summary.bigExpenses.length > 0 ? (
            <BigExpenses
              snapshotId={snapshot.id}
              items={summary.bigExpenses}
              explained={summary.explained}
              unexplained={summary.unexplained}
            />
          ) : null}
        </>
      ) : (
        <Card>
          <Text style={styles.cardTitle}>Primer cierre guardado</Text>
          <Hint>Desde el próximo cierre verás cuánto gastaste, comparando contra estos saldos.</Hint>
        </Card>
      )}

      {summary.pendingObligations.length > 0 ? (
        <Card>
          <Text style={styles.cardTitle} accessibilityRole="header">
            Por pagar antes del próximo cierre
          </Text>
          {summary.pendingObligations.map((p) => (
            <Line key={p.obligationId} label={p.concept} value={formatMoney(cop(p.amount))} />
          ))}
          <View style={styles.rule} />
          <Line
            label="Total"
            value={formatMoney(cop(summary.pendingObligations.reduce((s, p) => s + p.amount, 0)))}
            strong
          />
          <Hint>Se descuenta de tu disponible y cuenta como gasto de este mes.</Hint>
        </Card>
      ) : null}

      <SectionLabel>Consejos de este cierre</SectionLabel>
      {summary.advice.length > 0 ? (
        summary.advice.map((a) => <AdviceCard key={a.id} advice={a} isNew />)
      ) : (
        <Card variant="success">
          <Text style={styles.cardTitle}>Todo en orden este mes</Text>
        </Card>
      )}
    </Screen>
  );
}

function SpendingCard({ inferred, budget, deviation }: { inferred: number; budget?: number; deviation?: number }) {
  const over = (deviation ?? 0) > 0;
  return (
    <Card variant={budget === undefined ? 'default' : over ? 'warning' : 'success'}>
      <Text style={styles.label}>Gastaste aprox.</Text>
      <Text style={styles.display} accessibilityLabel={`Gastaste aproximadamente ${formatMoney(cop(inferred))}`}>
        {formatMoney(cop(inferred))}
      </Text>
      {budget !== undefined && deviation !== undefined ? (
        <>
          <View style={styles.budgetRow}>
            <Text style={styles.body}>Presupuesto {formatMoney(cop(budget))}</Text>
            <Badge
              tone={over ? 'warning' : 'success'}
              label={over ? `+${formatMoney(cop(deviation))}` : `${formatMoney(cop(-deviation))} menos`}
            />
          </View>
          <ProgressBar
            value={budget > 0 ? inferred / budget : 1}
            tone={over ? 'warning' : 'success'}
            height={8}
            label="Gasto frente al presupuesto"
          />
        </>
      ) : null}
    </Card>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.line}>
      <Text style={[styles.body, strong && styles.strong]}>{label}</Text>
      <Text style={[styles.amount, strong && styles.strong]}>{value}</Text>
    </View>
  );
}

function BigExpenses({
  snapshotId,
  items,
  explained,
  unexplained,
}: {
  snapshotId: number;
  items: { id: number; description: string; amount: number }[];
  explained: number;
  unexplained: number;
}) {
  const [open, setOpen] = useState(false);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string | null>(null);

  const save = () => {
    const value = parseMoneyInput(amount, 'COP');
    if (!description.trim()) return setError('Escribe qué fue');
    if (!value || value <= 0) return setError('Escribe un monto mayor que 0');
    createBigExpense(db, { snapshotId, description: description.trim(), amount: value });
    setDescription('');
    setAmount('');
    setError(null);
    setOpen(false);
  };

  return (
    <Card>
      <Text style={styles.cardTitle} accessibilityRole="header">
        ¿Algo grande este mes?
      </Text>
      <Hint>Un gasto fuera de lo normal explica parte de lo que te pasaste.</Hint>
      {items.map((e) => (
        <View key={e.id} style={styles.line}>
          <Text style={[styles.body, styles.flex]}>{e.description}</Text>
          <Text style={styles.amount}>{formatMoney(cop(e.amount))}</Text>
          <TextButton label="Quitar" tone="danger" onPress={() => deleteBigExpense(db, e.id)} />
        </View>
      ))}
      {items.length > 0 ? (
        <>
          <Line label="Explicado" value={formatMoney(cop(explained))} />
          <Line label="Sin explicar" value={formatMoney(cop(unexplained))} strong />
        </>
      ) : null}
      {open ? (
        <View style={styles.form}>
          <TextField label="Qué fue" value={description} onChangeText={setDescription} placeholder="Arreglo del carro" autoFocus />
          <MoneyField label="Monto" value={amount} onChangeText={setAmount} currency="COP" />
          {error ? <Hint tone="danger">{error}</Hint> : null}
          <View style={styles.actions}>
            <View style={styles.flex}>
              <SecondaryButton label="Cancelar" onPress={() => setOpen(false)} />
            </View>
            <View style={styles.flex}>
              <SecondaryButton label="Guardar gasto" onPress={save} />
            </View>
          </View>
        </View>
      ) : (
        <SecondaryButton label="+ Registrar gasto" onPress={() => setOpen(true)} />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  cardTitle: { ...typography.cardTitle, color: colors.text },
  label: { ...typography.label, color: colors.textMuted },
  display: { ...typography.display, color: colors.text },
  body: { ...typography.body, color: colors.textBody },
  amount: { ...typography.body, color: colors.text, fontVariant: ['tabular-nums'] },
  strong: { fontFamily: typography.cardTitle.fontFamily, color: colors.text },
  budgetRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: space.sm },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  rule: { height: 1, backgroundColor: colors.border },
  form: { gap: space.md },
  actions: { flexDirection: 'row', gap: space.sm },
});
