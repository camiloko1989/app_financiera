import { useRouter } from 'expo-router';
import { useState } from 'react';

import { db } from '@/data/db';
import { createIncome, deleteIncome, listIncomes, updateIncome } from '@/data/repositories';
import { formatMoneyInput, parseMoneyInput } from '@/domain/money';
import type { Currency, Frequency } from '@/domain/types';
import { confirmDelete, FormScreen, trySave, useIdParam } from '@/features/setup/form-kit';
import { CURRENCY_OPTIONS, FREQUENCY_OPTIONS, INCOME_KIND_OPTIONS } from '@/features/setup/labels';
import { MoneyField, TextField } from '@/ui/fields';
import { SegmentedControl } from '@/ui/SegmentedControl';

type Kind = (typeof INCOME_KIND_OPTIONS)[number]['value'];

export default function IngresoScreen() {
  const router = useRouter();
  const id = useIdParam();
  const memberId = useIdParam('member');
  const [initial] = useState(() => (id ? listIncomes(db).find((i) => i.id === id) : undefined));

  const [concept, setConcept] = useState(initial?.concept ?? '');
  const [currency, setCurrency] = useState<Currency>(initial?.currency ?? 'COP');
  const [amount, setAmount] = useState(initial ? formatMoneyInput(initial.amount, initial.currency) : '');
  const [kind, setKind] = useState<Kind>(initial?.kind ?? 'fijo');
  const [frequency, setFrequency] = useState<Frequency>(initial?.frequency ?? 'mensual');
  const [error, setError] = useState<string | null>(null);

  const save = () => {
    const parsed = parseMoneyInput(amount, currency);
    if (parsed === null || parsed <= 0) {
      setError('Escribe un monto válido');
      return false;
    }
    const owner = initial?.memberId ?? memberId;
    if (!owner) {
      setError('Falta el miembro');
      return false;
    }
    const data = { memberId: owner, concept: concept.trim() || null, amount: parsed, currency, kind, frequency };
    return trySave(setError, () => (id ? updateIncome(db, id, data) : createIncome(db, data)));
  };

  return (
    <FormScreen
      title={id ? 'Editar ingreso' : 'Nuevo ingreso'}
      onSave={save}
      onDelete={
        id
          ? () =>
              confirmDelete('este ingreso', () => {
                deleteIncome(db, id);
                router.back();
              })
          : undefined
      }
      error={error}>
      <TextField label="Concepto (opcional)" value={concept} onChangeText={setConcept} placeholder="Salario, bono, arriendo" />
      <MoneyField label="Monto" value={amount} onChangeText={setAmount} currency={currency} autoFocus={!id} />
      <SegmentedControl label="Moneda" options={CURRENCY_OPTIONS} value={currency} onChange={setCurrency} />
      <SegmentedControl label="Tipo" options={INCOME_KIND_OPTIONS} value={kind} onChange={setKind} />
      <SegmentedControl label="Frecuencia" options={FREQUENCY_OPTIONS} value={frequency} onChange={setFrequency} />
    </FormScreen>
  );
}
