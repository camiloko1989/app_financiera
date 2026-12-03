// Hogar (pantallas.md §4.6): reparto proporcional y quién le debe a quién (M4).
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { getHouseholdSplit, type HouseholdView } from '@/application/household';
import { useDbQuery } from '@/data/use-query';
import { monthName } from '@/domain/month-close';
import { formatMoney } from '@/domain/money';
import { PrimaryButton, TextButton } from '@/ui/Button';
import { Card, Hint, SectionLabel } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { splitColor, SplitBar } from '@/ui/SplitBar';
import { colors, space, touch, typography } from '@/ui/theme';

const cop = (amount: number) => formatMoney({ amount, currency: 'COP' });
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function HogarScreen() {
  const router = useRouter();
  const view = useDbQuery(getHouseholdSplit);
  const addShared = () => router.push({ pathname: '/editar/obligacion', params: { shared: '1' } });

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          Hogar
        </Text>
        {view ? <Text style={styles.month}>{capitalize(monthName(view.month))}</Text> : null}
      </View>

      {!view ? (
        <Hint>Registra a los miembros del hogar y un saldo para ver el reparto.</Hint>
      ) : view.members.length < 2 ? (
        <Card>
          <Text style={styles.cardTitle}>Agrega a otro miembro del hogar</Text>
          <Text style={styles.body}>
            Con dos o más miembros la app reparte los gastos compartidos según el ingreso de cada uno y te dice
            quién le debe a quién.
          </Text>
          <PrimaryButton label="Agregar miembro" onPress={() => router.push('/editar/miembro')} />
        </Card>
      ) : (
        <>
          <SplitCard view={view} onChange={() => router.push('/datos/reparto')} />
          <BalanceCard view={view} />
          <SharedCard
            view={view}
            onAdd={addShared}
            onOpen={(id) => router.push({ pathname: '/editar/obligacion', params: { id: String(id) } })}
          />
        </>
      )}
    </Screen>
  );
}

function SplitCard({ view, onChange }: { view: HouseholdView; onChange: () => void }) {
  const label = view.members.map((m) => `${m.name} ${m.percent}%`).join(', ');
  return (
    <Card>
      <Text style={styles.cardTitle}>Reparto por ingreso</Text>
      <SplitBar
        label={`Reparto: ${label}`}
        parts={view.members.map((m, i) => ({ value: m.percent, color: splitColor(i) }))}
      />
      <View style={styles.members}>
        {view.members.map((m, i) => (
          <View key={m.memberId} style={styles.member}>
            <View style={styles.memberName}>
              <View style={[styles.dot, { backgroundColor: splitColor(i) }]} />
              <Text style={styles.label} numberOfLines={1}>
                {m.name} · {m.percent}%
              </Text>
            </View>
            <Text style={styles.amount}>{cop(m.income)}</Text>
            {m.incomeCount > 1 ? <Text style={styles.caption}>suma {m.incomeCount} ingresos</Text> : null}
          </View>
        ))}
      </View>
      {view.manualIncomplete ? (
        <Hint tone="danger">Los porcentajes manuales no suman 100%. Revísalos en Reparto de gastos.</Hint>
      ) : null}
      <View style={styles.modeRow}>
        <Text style={styles.caption}>{view.mode === 'manual' ? 'Fijado a mano' : 'Calculado automático'} ·</Text>
        <TextButton label="cambiar" onPress={onChange} />
      </View>
    </Card>
  );
}

function BalanceCard({ view }: { view: HouseholdView }) {
  const b = view.balance;
  if (!b || view.totalShared === 0) return null;
  const creditor = b.kind === 'deuda' ? view.members.find((m) => m.memberId === b.creditorId) : undefined;
  return (
    <Card variant={view.balanceFavorsPrimary ? 'success' : 'warning'}>
      <Text style={styles.overline}>Balance del mes</Text>
      <Text style={styles.balance}>
        {b.kind === 'paz_y_salvo' ? 'Están a paz y salvo' : `${b.debtorName} le debe ${cop(b.amount)} a ${b.creditorName}`}
      </Text>
      {creditor ? (
        <Text style={styles.body}>
          {creditor.name} pagó {cop(creditor.paid)} en gastos compartidos y le tocaba {cop(creditor.share)}.
        </Text>
      ) : (
        <Text style={styles.body}>Cada uno pagó lo que le toca de los gastos compartidos.</Text>
      )}
    </Card>
  );
}

function SharedCard({
  view,
  onAdd,
  onOpen,
}: {
  view: HouseholdView;
  onAdd: () => void;
  onOpen: (obligationId: number) => void;
}) {
  return (
    <Card>
      <View style={styles.sharedHeader}>
        <Text style={[styles.cardTitle, styles.flex]}>Gastos compartidos</Text>
        <Text style={styles.amountStrong}>{cop(view.totalShared)}</Text>
      </View>

      {view.totalShared === 0 ? (
        <Hint>Aún no hay gastos compartidos. Marca una obligación como compartida para repartirla.</Hint>
      ) : (
        <View>
          <View style={styles.tableRow}>
            <Text style={[styles.caption, styles.flex]} />
            <Text style={[styles.caption, styles.col]}>Pagó</Text>
            <Text style={[styles.caption, styles.col]}>Le toca</Text>
          </View>
          {view.members.map((m) => (
            <View
              key={m.memberId}
              style={styles.tableRow}
              accessible
              accessibilityLabel={`${m.name}: pagó ${cop(m.paid)}, le toca ${cop(m.share)}`}>
              <Text style={[styles.label, styles.flex]} numberOfLines={1}>
                {m.name}
              </Text>
              <Text style={[styles.amount, styles.col]}>{cop(m.paid)}</Text>
              <Text style={[styles.amount, styles.col]}>{cop(m.share)}</Text>
            </View>
          ))}
        </View>
      )}

      {view.byPayer.map((g) => (
        <View key={g.memberId} style={styles.group}>
          <SectionLabel>{`Paga ${g.name}`}</SectionLabel>
          <View>
            {g.expenses.map((e) => (
              <Pressable
                key={e.obligationId}
                onPress={() => onOpen(e.obligationId)}
                accessibilityRole="button"
                accessibilityHint="Abre el gasto para editarlo"
                style={({ pressed }) => [styles.expense, pressed && styles.pressed]}>
                <Text style={[styles.body, styles.flex]} numberOfLines={2}>
                  {e.concept}
                </Text>
                <Text style={styles.amount}>{cop(e.monthly)}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ))}

      <TextButton label="+ Agregar gasto compartido" onPress={onAdd} />
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'baseline', gap: space.md },
  title: { ...typography.title, color: colors.text, flex: 1 },
  month: { ...typography.label, color: colors.textMuted },
  flex: { flex: 1 },
  cardTitle: { ...typography.cardTitle, color: colors.text },
  body: { ...typography.body, color: colors.textBody },
  label: { ...typography.label, color: colors.text },
  caption: { ...typography.caption, color: colors.textMuted },
  overline: { ...typography.overline, color: colors.textMuted },
  amount: { ...typography.label, color: colors.text, fontVariant: ['tabular-nums'], textAlign: 'right' },
  amountStrong: { ...typography.cardTitle, color: colors.text, fontVariant: ['tabular-nums'] },
  balance: { ...typography.section, color: colors.text },
  members: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  member: { flexBasis: '45%', flexGrow: 1, gap: 2 },
  memberName: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  dot: { width: 10, height: 10, borderRadius: 5 },
  modeRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  sharedHeader: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  tableRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.xs },
  col: { width: 104, textAlign: 'right' },
  group: { gap: space.md },
  expense: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: touch.min,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  pressed: { opacity: 0.6 },
});
