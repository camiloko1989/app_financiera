import { useRouter } from 'expo-router';
import { useState } from 'react';

import { defaultCountsAsLiquidity, deleteAccount, needsTrm, saveAccount } from '@/application/setup';
import { db } from '@/data/db';
import { getAccount, getPrimaryMember, getSetting, latestAccountBalances } from '@/data/repositories';
import { formatDateInput, parseDateInput } from '@/domain/dates';
import { formatMoneyInput, formatMoneyTyping, parseMoneyInput } from '@/domain/money';
import type { Currency, Liquidity } from '@/domain/types';
import { confirmDelete, FormScreen, MemberPicker, trySave, useIdParam } from '@/features/setup/form-kit';
import { CURRENCY_OPTIONS, LIQUIDITY_HINT, LIQUIDITY_OPTIONS } from '@/features/setup/labels';
import { Hint } from '@/ui/Card';
import { DateField, MoneyField, SwitchRow, TextField } from '@/ui/fields';
import { SegmentedControl } from '@/ui/SegmentedControl';

export default function CuentaScreen() {
  const router = useRouter();
  const id = useIdParam();
  const [initial] = useState(() => (id ? getAccount(db, id) : undefined));
  const [initialBalance] = useState(() => (id ? latestAccountBalances(db).get(id) : undefined));
  const [primaryId] = useState(() => getPrimaryMember(db)?.id);
  const [onboarded] = useState(() => getSetting(db, 'onboardingCompleted'));

  const [name, setName] = useState(initial?.name ?? '');
  const [institution, setInstitution] = useState(initial?.institution ?? '');
  const [currency, setCurrency] = useState<Currency>(initial?.currency ?? 'COP');
  const [liquidity, setLiquidity] = useState<Liquidity>(initial?.liquidity ?? 'inmediata');
  const [owner, setOwner] = useState<number | null>(initial ? initial.ownerMemberId : (primaryId ?? null));
  const [isInvestment, setIsInvestment] = useState(initial?.isInvestment ?? false);
  const [maturity, setMaturity] = useState(initial?.maturityDate ? formatDateInput(initial.maturityDate) : '');
  // undefined = usar el default (D4) hasta que la persona lo toque
  const [counts, setCounts] = useState<boolean | undefined>(initial?.countsAsLiquidity);
  const [balance, setBalance] = useState(
    initialBalance === undefined ? '' : formatMoneyInput(initialBalance, initial?.currency ?? 'COP'),
  );
  const [trm, setTrm] = useState('');
  const [error, setError] = useState<string | null>(null);

  const countsValue = counts ?? defaultCountsAsLiquidity(liquidity, owner, primaryId);
  const askTrm = needsTrm(db, currency);

  const save = () => {
    if (!name.trim()) return fail('Escribe el nombre de la cuenta');
    const maturityDate = liquidity === 'con_fecha' && maturity.trim() ? parseDateInput(maturity) : null;
    if (liquidity === 'con_fecha' && maturity.trim() && !maturityDate) return fail('La fecha de vencimiento no es válida');
    const parsedBalance = balance.trim() ? parseMoneyInput(balance, currency) : null;
    if (balance.trim() && parsedBalance === null) return fail('El saldo no es un monto válido');
    if (!id && parsedBalance === null) return fail('Escribe el saldo de hoy (puede ser 0)');
    const trmCents = askTrm && trm.trim() ? parseMoneyInput(trm, 'USD') : undefined;
    if (askTrm && parsedBalance !== null && !trmCents) return fail('Escribe la TRM de hoy para el saldo en dólares');

    const changed = parsedBalance !== null && parsedBalance !== initialBalance;
    return trySave(setError, () =>
      saveAccount(
        db,
        {
          name: name.trim(),
          institution: institution.trim() || null,
          currency,
          liquidity,
          ownerMemberId: owner,
          isInvestment,
          maturityDate,
          countsAsLiquidity: liquidity === 'inmediata' ? countsValue : false,
        },
        changed ? { balance: parsedBalance, trmCents: trmCents ?? undefined } : null,
        id,
      ),
    );
  };

  function fail(message: string) {
    setError(message);
    return false;
  }

  return (
    <FormScreen
      title={id ? 'Editar cuenta' : 'Nueva cuenta'}
      onSave={save}
      onDelete={
        id
          ? () =>
              confirmDelete(
                initial?.name ?? 'la cuenta',
                () => {
                  deleteAccount(db, id);
                  router.back();
                },
                onboarded ? 'Si ya tiene saldos en cierres anteriores, se archiva y el historial se conserva.' : undefined,
              )
          : undefined
      }
      error={error}>
      <TextField label="Nombre" value={name} onChangeText={setName} placeholder="Nequi, Davivienda ahorros" autoFocus={!id} />
      <TextField label="Entidad (opcional)" value={institution} onChangeText={setInstitution} />
      <SegmentedControl label="Moneda" options={CURRENCY_OPTIONS} value={currency} onChange={setCurrency} />
      <SegmentedControl label="Liquidez" options={LIQUIDITY_OPTIONS} value={liquidity} onChange={setLiquidity} />
      <Hint>{LIQUIDITY_HINT[liquidity]}</Hint>
      {liquidity === 'con_fecha' ? (
        <DateField label="Fecha de vencimiento" value={maturity} onChangeText={setMaturity} hint="Para avisarte antes de que venza." clearable />
      ) : null}
      <MemberPicker label="¿De quién es?" value={owner} onChange={setOwner} allowShared />
      <MoneyField
        label={id ? 'Saldo actual' : 'Saldo de hoy'}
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
          hint="La encuentras en tu banco o en Google. Ej.: 3.712,45"
        />
      ) : null}
      {liquidity === 'inmediata' ? (
        <SwitchRow
          label="Cuenta como liquidez"
          hint="Se suma a la plata disponible para emergencias."
          value={countsValue}
          onValueChange={setCounts}
        />
      ) : null}
      <SwitchRow
        label="Genera rendimiento"
        hint="Marca las cuentas que son inversión (no cuentan como plata quieta)."
        value={isInvestment}
        onValueChange={setIsInvestment}
      />
    </FormScreen>
  );
}
