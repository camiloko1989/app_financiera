import { useRouter } from 'expo-router';
import { useState } from 'react';

import { deleteDebt, needsTrm, saveDebt } from '@/application/setup';
import { db } from '@/data/db';
import { getDebt, getPrimaryMember, getSetting, latestDebtBalances } from '@/data/repositories';
import { formatDecimal, formatMoneyInput, formatMoneyTyping, parseDecimalInput, parseMoneyInput } from '@/domain/money';
import { annualRate, monthlyRate } from '@/domain/rates';
import type { Currency, DebtDirection, DebtKind, RateUnit } from '@/domain/types';
import { confirmDelete, FormScreen, MemberPicker, trySave, useIdParam } from '@/features/setup/form-kit';
import {
  CURRENCY_OPTIONS,
  DEBT_DIRECTION_OPTIONS,
  DEBT_KIND_OPTIONS,
  RATE_UNIT_OPTIONS,
} from '@/features/setup/labels';
import { Hint } from '@/ui/Card';
import { MoneyField, TextField } from '@/ui/fields';
import { SegmentedControl } from '@/ui/SegmentedControl';

export default function DeudaScreen() {
  const router = useRouter();
  const id = useIdParam();
  const [initial] = useState(() => (id ? getDebt(db, id) : undefined));
  const [initialBalance] = useState(() => (id ? latestDebtBalances(db).get(id) : undefined));
  const [primaryId] = useState(() => getPrimaryMember(db)?.id);
  const [onboarded] = useState(() => getSetting(db, 'onboardingCompleted'));

  const [name, setName] = useState(initial?.name ?? '');
  const [direction, setDirection] = useState<DebtDirection>(initial?.direction ?? 'debo');
  const [kind, setKind] = useState<DebtKind>(initial?.kind ?? 'tarjeta_credito');
  const [currency, setCurrency] = useState<Currency>(initial?.currency ?? 'COP');
  const [rate, setRate] = useState(initial?.rateBps != null ? formatDecimal(initial.rateBps / 100, 2) : '');
  const [rateUnit, setRateUnit] = useState<RateUnit>(initial?.rateUnit ?? 'EM');
  const [installment, setInstallment] = useState(
    initial?.installment != null ? formatMoneyInput(initial.installment, initial.currency) : '',
  );
  const [term, setTerm] = useState(initial?.termMonths != null ? String(initial.termMonths) : '');
  const [owner, setOwner] = useState<number | null>(initial ? initial.ownerMemberId : (primaryId ?? null));
  const [balance, setBalance] = useState(
    initialBalance === undefined ? '' : formatMoneyInput(initialBalance, initial?.currency ?? 'COP'),
  );
  const [trm, setTrm] = useState('');
  const [error, setError] = useState<string | null>(null);

  // "Me deben" solo tiene sentido como deuda informal (Acreedores).
  const effectiveKind: DebtKind = direction === 'me_deben' ? 'informal' : kind;
  const formal = effectiveKind !== 'informal';
  const askTrm = needsTrm(db, currency);

  const ratePct = parseDecimalInput(rate);
  const rateBps = ratePct === null ? null : Math.round(ratePct * 100);
  const equivalent =
    rateBps === null
      ? null
      : rateUnit === 'EM'
        ? `Equivale a ${formatDecimal(annualRate(rateBps, 'EM') * 100, 2)}% anual`
        : `Equivale a ${formatDecimal(monthlyRate(rateBps, 'EA') * 100, 2)}% mensual`;

  function fail(message: string) {
    setError(message);
    return false;
  }

  const save = () => {
    if (!name.trim()) return fail('Escribe el nombre de la deuda');
    if (formal && rate.trim() && rateBps === null) return fail('La tasa no es un número válido');
    const parsedInstallment = formal && installment.trim() ? parseMoneyInput(installment, currency) : null;
    if (formal && installment.trim() && parsedInstallment === null) return fail('La cuota no es un monto válido');
    const termMonths = formal && term.trim() ? Number(term) : null;
    if (termMonths !== null && (!Number.isInteger(termMonths) || termMonths < 1)) return fail('El plazo debe ser un número de meses');
    const parsedBalance = balance.trim() ? parseMoneyInput(balance, currency) : null;
    if (balance.trim() && parsedBalance === null) return fail('El saldo no es un monto válido');
    if (!id && parsedBalance === null) return fail('Escribe el saldo de hoy');
    const trmCents = askTrm && trm.trim() ? parseMoneyInput(trm, 'USD') : undefined;
    if (askTrm && parsedBalance !== null && !trmCents) return fail('Escribe la TRM de hoy para el saldo en dólares');

    const changed = parsedBalance !== null && parsedBalance !== initialBalance;
    return trySave(setError, () =>
      saveDebt(
        db,
        {
          name: name.trim(),
          kind: effectiveKind,
          direction,
          currency,
          rateBps: formal ? rateBps : null,
          rateUnit: formal && rateBps !== null ? rateUnit : null,
          installment: parsedInstallment,
          termMonths,
          ownerMemberId: owner,
        },
        changed ? { balance: parsedBalance, trmCents: trmCents ?? undefined } : null,
        id,
      ),
    );
  };

  return (
    <FormScreen
      title={id ? 'Editar deuda' : 'Nueva deuda'}
      onSave={save}
      onDelete={
        id
          ? () =>
              confirmDelete(initial?.name ?? 'la deuda', () => {
                deleteDebt(db, id);
                router.back();
              })
          : undefined
      }
      error={error}>
      <SegmentedControl label="Dirección" options={DEBT_DIRECTION_OPTIONS} value={direction} onChange={setDirection} />
      <TextField
        label="Nombre"
        value={name}
        onChangeText={setName}
        placeholder={direction === 'debo' ? 'TC Rappi, Hipoteca, Deuda mamá' : 'Préstamo a mi hermano'}
        autoFocus={!id}
      />
      {direction === 'debo' ? (
        <SegmentedControl label="Tipo" options={DEBT_KIND_OPTIONS} value={kind} onChange={setKind} />
      ) : (
        <Hint>Lo que te deben suma a tu patrimonio.</Hint>
      )}
      <SegmentedControl label="Moneda" options={CURRENCY_OPTIONS} value={currency} onChange={setCurrency} />
      <MoneyField
        label={direction === 'debo' ? 'Saldo que debes hoy' : 'Saldo que te deben hoy'}
        value={balance}
        onChangeText={setBalance}
        currency={currency}
        hint={id && onboarded ? 'Si lo cambias, queda como corrección del último cierre.' : undefined}
      />
      {askTrm ? (
        <TextField
          label="TRM de hoy (pesos por dólar)"
          value={trm}
          onChangeText={(t) => setTrm(formatMoneyTyping(t, 'USD'))}
          prefix="$"
          keyboardType="decimal-pad"
          align="right"
        />
      ) : null}
      {formal ? (
        <>
          <TextField
            label="Tasa de interés (opcional)"
            value={rate}
            onChangeText={setRate}
            keyboardType="decimal-pad"
            suffix="%"
            align="right"
            hint={equivalent ?? 'Sale en el extracto. Se usa en "¿Lo compro?" para calcular intereses.'}
          />
          <SegmentedControl label="La tasa es" options={RATE_UNIT_OPTIONS} value={rateUnit} onChange={setRateUnit} />
          <MoneyField label="Cuota mensual (opcional)" value={installment} onChangeText={setInstallment} currency={currency} />
          <TextField label="Plazo (opcional)" value={term} onChangeText={setTerm} keyboardType="number-pad" suffix="meses" align="right" />
        </>
      ) : direction === 'debo' ? (
        <Hint>Las deudas informales no llevan tasa ni cuota. Te avisamos si pasan meses sin moverse.</Hint>
      ) : null}
      <MemberPicker label="¿De quién es?" value={owner} onChange={setOwner} allowShared sharedLabel="Del hogar" />
    </FormScreen>
  );
}
