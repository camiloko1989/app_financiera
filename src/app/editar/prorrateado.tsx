import { useRouter } from 'expo-router';
import { useState } from 'react';

import { todayIso } from '@/application/context';
import { db } from '@/data/db';
import { archiveProrated, createProrated, getPrimaryMember, getProrated, updateProrated } from '@/data/repositories';
import { addMonths, formatDate, formatDateInput, parseDateInput } from '@/domain/dates';
import { formatMoney, formatMoneyInput, parseMoneyInput } from '@/domain/money';
import { confirmDelete, FormScreen, MemberPicker, trySave, useIdParam } from '@/features/setup/form-kit';
import { Hint } from '@/ui/Card';
import { DateField, MoneyField, TextField } from '@/ui/fields';

export default function ProrrateadoScreen() {
  const router = useRouter();
  const id = useIdParam();
  const [initial] = useState(() => (id ? getProrated(db, id) : undefined));

  const [concept, setConcept] = useState(initial?.concept ?? '');
  const [cost, setCost] = useState(initial ? formatMoneyInput(initial.cost, 'COP') : '');
  const [months, setMonths] = useState(initial ? String(initial.durationMonths) : '');
  const [owner, setOwner] = useState<number | null>(initial?.ownerMemberId ?? getPrimaryMember(db)?.id ?? null);
  const [start, setStart] = useState(formatDateInput(initial?.startDate ?? todayIso()));
  const [error, setError] = useState<string | null>(null);

  const parsedCost = parseMoneyInput(cost, 'COP');
  const parsedMonths = Number(months);
  const validMonths = Number.isInteger(parsedMonths) && parsedMonths >= 1;
  const startIso = parseDateInput(start);
  const monthly = parsedCost && validMonths ? Math.round(parsedCost / parsedMonths) : null;

  const save = () => {
    if (!concept.trim()) return fail('Escribe el concepto');
    if (!parsedCost || parsedCost <= 0) return fail('Escribe un costo válido');
    if (!validMonths) return fail('La duración debe ser de al menos 1 mes');
    if (!owner) return fail('Primero agrega a los miembros del hogar');
    const startDate = parseDateInput(start);
    if (!startDate) return fail('Elige desde cuándo cuenta');
    const data = { concept: concept.trim(), cost: parsedCost, durationMonths: parsedMonths, ownerMemberId: owner, startDate };
    return trySave(setError, () => (id ? updateProrated(db, id, data) : createProrated(db, data)));
  };

  function fail(message: string) {
    setError(message);
    return false;
  }

  return (
    <FormScreen
      title={id ? 'Editar gasto prorrateado' : 'Nuevo gasto prorrateado'}
      onSave={save}
      onDelete={
        id
          ? () =>
              confirmDelete(initial?.concept ?? 'el gasto', () => {
                archiveProrated(db, id);
                router.back();
              })
          : undefined
      }
      error={error}>
      <TextField label="Concepto" value={concept} onChangeText={setConcept} placeholder="Tratamiento, seguro anual" autoFocus={!id} />
      <MoneyField label="Costo total" value={cost} onChangeText={setCost} currency="COP" />
      <TextField label="Duración" value={months} onChangeText={setMonths} keyboardType="number-pad" suffix="meses" align="right" />
      {monthly ? (
        <Hint>
          Equivale a {formatMoney({ amount: monthly, currency: 'COP' })} al mes
          {startIso && validMonths ? ` hasta ${formatDate(addMonths(startIso, parsedMonths - 1), { day: false })}` : ''}.
        </Hint>
      ) : null}
      <MemberPicker label="¿De quién es?" value={owner} onChange={setOwner} />
      <DateField label="Desde" value={start} onChangeText={setStart} hint="Deja de contar como gasto cuando se cumple la duración." />
    </FormScreen>
  );
}
