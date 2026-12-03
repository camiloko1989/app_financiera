import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { db } from '@/data/db';
import {
  archiveObligation,
  createObligation,
  getObligation,
  getPrimaryMember,
  listMembers,
  updateObligation,
} from '@/data/repositories';
import { formatMoneyInput, parseMoneyInput } from '@/domain/money';
import type { Currency, Frequency } from '@/domain/types';
import { confirmDelete, FormScreen, MemberPicker, trySave, useIdParam } from '@/features/setup/form-kit';
import { CURRENCY_OPTIONS, FREQUENCY_OPTIONS } from '@/features/setup/labels';
import { MoneyField, SwitchRow, TextField } from '@/ui/fields';
import { SegmentedControl } from '@/ui/SegmentedControl';

export default function ObligacionScreen() {
  const router = useRouter();
  const id = useIdParam();
  // "+ Agregar gasto compartido" desde Hogar abre el formulario con `?shared=1`
  const { shared: sharedParam } = useLocalSearchParams<{ shared?: string }>();
  const [initial] = useState(() => (id ? getObligation(db, id) : undefined));
  const [hasHousehold] = useState(() => listMembers(db).length > 1);

  const [concept, setConcept] = useState(initial?.concept ?? '');
  const [currency, setCurrency] = useState<Currency>(initial?.currency ?? 'COP');
  const [amount, setAmount] = useState(initial ? formatMoneyInput(initial.amount, initial.currency) : '');
  const [frequency, setFrequency] = useState<Frequency>(initial?.frequency ?? 'mensual');
  const [payer, setPayer] = useState<number | null>(initial?.payerMemberId ?? getPrimaryMember(db)?.id ?? null);
  const [shared, setShared] = useState(initial?.shared ?? sharedParam === '1');
  const [paymentMethod, setPaymentMethod] = useState(initial?.paymentMethod ?? '');
  const [error, setError] = useState<string | null>(null);

  const save = () => {
    const parsed = parseMoneyInput(amount, currency);
    if (!concept.trim()) return fail('Escribe el concepto');
    if (parsed === null || parsed <= 0) return fail('Escribe un monto válido');
    if (!payer) return fail('Primero agrega a los miembros del hogar');
    const data = {
      concept: concept.trim(),
      amount: parsed,
      currency,
      frequency,
      payerMemberId: payer,
      shared,
      paymentMethod: paymentMethod.trim() || null,
    };
    return trySave(setError, () => (id ? updateObligation(db, id, data) : createObligation(db, data)));
  };

  function fail(message: string) {
    setError(message);
    return false;
  }

  return (
    <FormScreen
      title={id ? 'Editar obligación' : sharedParam === '1' ? 'Nuevo gasto compartido' : 'Nueva obligación'}
      onSave={save}
      onDelete={
        id
          ? () =>
              confirmDelete(initial?.concept ?? 'la obligación', () => {
                archiveObligation(db, id);
                router.back();
              })
          : undefined
      }
      error={error}>
      <TextField label="Concepto" value={concept} onChangeText={setConcept} placeholder="Cuota apto, administración, internet" autoFocus={!id} />
      <MoneyField label="Monto" value={amount} onChangeText={setAmount} currency={currency} />
      <SegmentedControl label="Moneda" options={CURRENCY_OPTIONS} value={currency} onChange={setCurrency} />
      <SegmentedControl label="Frecuencia" options={FREQUENCY_OPTIONS} value={frequency} onChange={setFrequency} />
      <MemberPicker label="¿Quién la paga?" value={payer} onChange={setPayer} />
      {hasHousehold ? (
        <SwitchRow
          label="Es un gasto compartido del hogar"
          hint="Se reparte entre los miembros según la proporción de ingresos."
          value={shared}
          onValueChange={setShared}
        />
      ) : null}
      <TextField label="Medio de pago (opcional)" value={paymentMethod} onChangeText={setPaymentMethod} placeholder="Débito automático, TC Nu" />
    </FormScreen>
  );
}
