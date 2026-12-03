import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { todayIso } from '@/application/context';
import { completeMonthClose, getMonthCloseDraft, MonthCloseError, type DraftAccount } from '@/application/month-close';
import { refreshTrm, type TrmResult } from '@/application/trm';
import { db } from '@/data/db';
import { formatDate } from '@/domain/dates';
import { amountToCop, formatMoney, formatMoneyInput, formatMoneyTyping, parseMoneyInput } from '@/domain/money';
import { isLargeChange, monthName } from '@/domain/month-close';
import type { Currency } from '@/domain/types';
import { useMonthCloseDraft, type RowKey } from '@/features/month-close/draft-store';
import { Badge } from '@/ui/Badge';
import { PrimaryButton, SecondaryButton, TextButton } from '@/ui/Button';
import { Card, Hint, SectionLabel } from '@/ui/Card';
import { MoneyField, SwitchRow, TextField } from '@/ui/fields';
import { MoneyInput } from '@/ui/MoneyInput';
import { ProgressBar } from '@/ui/ProgressBar';
import { Screen } from '@/ui/Screen';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { colors, space, typography } from '@/ui/theme';

interface Row {
  key: RowKey;
  name: string;
  currency: Currency;
  previous: number;
}

export default function CierreScreen() {
  const router = useRouter();
  const [today] = useState(() => todayIso());
  const [draft] = useState(() => getMonthCloseDraft(db, today));
  const [trm, setTrmResult] = useState<TrmResult | null>(null);
  const [editingTrm, setEditingTrm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const store = useMonthCloseDraft();
  const { start } = store;

  useEffect(() => start(today), [start, today]);

  useEffect(() => {
    if (!draft.needsTrm) return;
    let alive = true;
    refreshTrm(db).then((r) => alive && setTrmResult(r));
    return () => {
      alive = false;
    };
  }, [draft.needsTrm]);

  const title = `Cierre de ${monthName(today)}`;
  const back = () => router.back();

  if (draft.closedToday && draft.previousSnapshot) {
    const id = draft.previousSnapshot.id;
    return (
      <Screen title={title} onBack={back}>
        <Card variant="warning">
          <Text style={styles.cardTitle}>Ya registraste saldos hoy</Text>
          <Hint>
            Cada cierre compara contra el anterior, así que se hace uno por día. Si algo quedó mal, corrige el saldo
            desde la pestaña Mis datos.
          </Hint>
          <SecondaryButton label="Ver el resumen" onPress={() => router.replace(`/cierre/resumen?id=${id}`)} />
        </Card>
      </Screen>
    );
  }

  const accountRows: (Row & { account: DraftAccount })[] = draft.accounts.map((a) => ({
    key: `a:${a.id}`,
    name: a.name,
    currency: a.currency,
    previous: a.previous,
    account: a,
  }));
  const debtRows: Row[] = draft.debts.map((d) => ({
    key: `d:${d.id}`,
    name: d.name,
    currency: d.currency,
    previous: d.previous,
  }));

  const textOf = (r: Row) => store.values[r.key] ?? formatMoneyInput(r.previous, r.currency);
  const parsed = (r: Row) => parseMoneyInput(textOf(r), r.currency);
  const rowError = (r: Row): string | null => {
    const v = parsed(r);
    if (v === null || v < 0) return 'Escribe un monto válido (0 o más)';
    if (isLargeChange(r.previous, v) && !store.confirmed[r.key]) {
      return `¿Seguro? Antes tenías ${formatMoney({ amount: r.previous, currency: r.currency })}`;
    }
    return null;
  };

  const trmCents = store.trm !== null ? parseMoneyInput(store.trm, 'USD') : (trm?.cents ?? 0);
  const pendingTotal = draft.obligations
    .filter((o) => !store.paid[o.id])
    .reduce((s, o) => s + amountToCop(o.monthlyAmount, o.currency, trmCents ?? 0), 0);

  const save = () => {
    setError(null);
    const all = [...accountRows, ...debtRows];
    if (all.some((r) => rowError(r))) {
      return setError('Revisa los montos marcados: confirma los cambios grandes o corrige los inválidos.');
    }
    if (draft.needsTrm && !(trmCents && trmCents > 0)) {
      setEditingTrm(true);
      return setError('Escribe la TRM de hoy para los saldos en dólares.');
    }
    const contributions: Record<number, number | null> = {};
    for (const { account: a } of accountRows) {
      if (a.liquidity !== 'volatil') continue;
      const text = store.contributions[a.id];
      if (text === undefined || text === null) {
        contributions[a.id] = null;
        continue;
      }
      const v = parseMoneyInput(text, a.currency);
      if (v === null || v < 0) return setError(`El aporte de ${a.name} no es un monto válido.`);
      contributions[a.id] = v;
    }
    setSaving(true);
    try {
      const result = completeMonthClose(
        db,
        {
          trmCents: trmCents ?? 0,
          accounts: accountRows.map((r) => ({
            accountId: r.account.id,
            balance: parsed(r)!,
            contribution: contributions[r.account.id] ?? null,
          })),
          debts: draft.debts.map((d, i) => ({ debtId: d.id, balance: parsed(debtRows[i])! })),
          paidObligationIds: draft.obligations.filter((o) => store.paid[o.id]).map((o) => o.id),
        },
        today,
      );
      store.reset();
      router.replace(`/cierre/resumen?id=${result.snapshot.id}`);
    } catch (e) {
      setSaving(false);
      setError(e instanceof MonthCloseError ? e.message : 'No se pudo guardar el cierre. Intenta de nuevo.');
    }
  };

  const renderRow = (r: Row, last: boolean, tag?: React.ReactNode) => {
    const err = rowError(r);
    const needsConfirm = err?.startsWith('¿Seguro?');
    return (
      <View key={r.key}>
        <MoneyInput
          label={r.name}
          previous={r.previous}
          value={textOf(r)}
          currency={r.currency}
          onChangeText={(t) => store.setValue(r.key, t)}
          tag={tag}
          error={err}
          last={last && !needsConfirm}
        />
        {needsConfirm ? (
          <View style={[styles.confirm, !last && styles.divider]}>
            <TextButton label="Sí, es correcto" onPress={() => store.confirm(r.key)} />
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <Screen
      title={title}
      subtitle={`${formatDate(today)} · solo corrige lo que cambió`}
      onBack={back}
      footer={
        <>
          {error ? <Hint tone="danger">{error}</Hint> : null}
          <PrimaryButton label={saving ? 'Guardando…' : 'Guardar y ver resumen'} onPress={save} disabled={saving} />
          <Text style={styles.caption}>Lo que no cambies se guarda igual que en el cierre anterior.</Text>
        </>
      }>
      <View style={styles.stepRow}>
        <Text style={styles.step}>Paso 1 de 2 · Saldos</Text>
        {draft.needsTrm && !editingTrm ? (
          <View style={styles.trmRow}>
            <Text style={styles.trm}>
              TRM hoy: {trmCents ? `$${formatMoneyInput(trmCents, 'USD')}` : trm ? 'sin dato' : 'cargando…'}
            </Text>
            <TextButton label="Editar" onPress={() => setEditingTrm(true)} />
          </View>
        ) : null}
      </View>
      <ProgressBar value={0.5} label="Paso 1 de 2" />
      {draft.needsTrm && trm?.stale && store.trm === null ? (
        <Hint tone="danger">
          {trm.cents
            ? `TRM sin actualizar: se usa la última guardada${trm.date ? ` (${formatDate(trm.date)})` : ''}. Puedes editarla.`
            : 'No se pudo traer la TRM. Escríbela a mano.'}
        </Hint>
      ) : null}
      {draft.needsTrm && editingTrm ? (
        <TextField
          label="TRM de hoy (pesos por dólar)"
          value={store.trm ?? (trm?.cents ? formatMoneyInput(trm.cents, 'USD') : '')}
          onChangeText={(t) => store.setTrm(formatMoneyTyping(t, 'USD'))}
          prefix="$"
          keyboardType="decimal-pad"
          align="right"
          hint="Ej.: 3.712,45"
        />
      ) : null}

      {accountRows.length > 0 ? (
        <>
          <SectionLabel>Cuentas</SectionLabel>
          <Card padded={false}>
            {accountRows.map((r, i) => {
              const a = r.account;
              const last = i === accountRows.length - 1;
              if (a.liquidity !== 'volatil') return renderRow(r, last);
              const contribution = store.contributions[a.id];
              const contributed = contribution !== undefined && contribution !== null;
              const suggested = a.suggestedContribution;
              return (
                <View key={r.key} style={!last && styles.divider}>
                  {renderRow(r, true, <Badge tone="warning" label="Volátil" />)}
                  <View style={styles.contribution}>
                    <SegmentedControl
                      label="¿Aportaste este mes?"
                      options={[
                        { value: 'no', label: 'No' },
                        {
                          value: 'si',
                          label: suggested ? `Sí, ${formatMoney({ amount: suggested, currency: a.currency })}` : 'Sí',
                        },
                      ]}
                      value={contributed ? 'si' : 'no'}
                      onChange={(v) =>
                        store.setContribution(
                          a.id,
                          v === 'no' ? null : suggested ? formatMoneyInput(suggested, a.currency) : '',
                        )
                      }
                    />
                    {contributed ? (
                      <MoneyField
                        label="Aporte del periodo"
                        value={contribution}
                        onChangeText={(t) => store.setContribution(a.id, t)}
                        currency={a.currency}
                        hint="Lo que pusiste de tu bolsillo. La valorización no cuenta como ahorro."
                      />
                    ) : null}
                  </View>
                </View>
              );
            })}
          </Card>
        </>
      ) : null}

      {debtRows.length > 0 ? (
        <>
          <SectionLabel>Deudas</SectionLabel>
          <Card padded={false}>
            {debtRows.map((r, i) =>
              renderRow(
                r,
                i === debtRows.length - 1,
                draft.debts[i].direction === 'me_deben' ? <Badge tone="success" label="Me deben" /> : undefined,
              ),
            )}
          </Card>
        </>
      ) : null}

      {draft.obligations.length > 0 ? (
        <>
          <SectionLabel>Gastos fijos del mes</SectionLabel>
          <Card>
            <Hint>
              Marca lo que ya pagaste. Lo que falte se descuenta de tu disponible, porque esa plata ya tiene dueño. Si lo
              pagas con tarjeta de crédito, márcalo como pagado.
            </Hint>
            {draft.obligations.map((o) => (
              <SwitchRow
                key={o.id}
                label={o.concept}
                hint={formatMoney({ amount: o.monthlyAmount, currency: o.currency })}
                value={!!store.paid[o.id]}
                onValueChange={(v) => store.setPaid(o.id, v)}
              />
            ))}
            <Text style={styles.caption}>
              {pendingTotal > 0
                ? `Por pagar: ${formatMoney({ amount: pendingTotal, currency: 'COP' })}`
                : 'Todo pagado'}
            </Text>
            {pendingTotal > 0 ? (
              <TextButton label="Ya pagué todos" onPress={() => store.payAll(draft.obligations.map((o) => o.id))} />
            ) : null}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  stepRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: space.sm },
  step: { ...typography.label, color: colors.textMuted },
  trmRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  trm: { ...typography.label, color: colors.text, fontVariant: ['tabular-nums'] },
  caption: { ...typography.caption, color: colors.textMuted, textAlign: 'center' },
  cardTitle: { ...typography.cardTitle, color: colors.text },
  confirm: { paddingHorizontal: space.lg, paddingBottom: space.sm, marginTop: -space.sm },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  contribution: { paddingHorizontal: space.lg, paddingBottom: space.md, gap: space.md },
});
