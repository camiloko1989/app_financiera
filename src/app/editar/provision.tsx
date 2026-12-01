import { useRouter } from 'expo-router';
import { useState } from 'react';

import { db } from '@/data/db';
import { archiveProvision, createProvision, getProvision, updateProvision } from '@/data/repositories';
import { formatDateInput, parseDateInput } from '@/domain/dates';
import { formatMoney, formatMoneyInput, parseMoneyInput } from '@/domain/money';
import { confirmDelete, FormScreen, trySave, useIdParam } from '@/features/setup/form-kit';
import { Hint } from '@/ui/Card';
import { DateField, MoneyField, TextField } from '@/ui/fields';

export default function ProvisionScreen() {
  const router = useRouter();
  const id = useIdParam();
  const [initial] = useState(() => (id ? getProvision(db, id) : undefined));

  const [concept, setConcept] = useState(initial?.concept ?? '');
  const [annual, setAnnual] = useState(initial ? formatMoneyInput(initial.annualAmount, 'COP') : '');
  const [due, setDue] = useState(initial ? formatDateInput(initial.dueDate) : '');
  const [saved, setSaved] = useState(initial ? formatMoneyInput(initial.savedAmount, 'COP') : '');
  const [error, setError] = useState<string | null>(null);

  const parsedAnnual = parseMoneyInput(annual, 'COP');

  const save = () => {
    if (!concept.trim()) return fail('Escribe el concepto');
    if (!parsedAnnual || parsedAnnual <= 0) return fail('Escribe el monto anual');
    const dueDate = parseDateInput(due);
    if (!dueDate) return fail('Escribe la próxima fecha de pago (DD/MM/AAAA)');
    const savedAmount = saved.trim() ? parseMoneyInput(saved, 'COP') : 0;
    if (savedAmount === null || savedAmount < 0) return fail('Lo apartado no es un monto válido');
    const data = { concept: concept.trim(), annualAmount: parsedAnnual, dueDate, savedAmount };
    return trySave(setError, () => (id ? updateProvision(db, id, data) : createProvision(db, data)));
  };

  function fail(message: string) {
    setError(message);
    return false;
  }

  return (
    <FormScreen
      title={id ? 'Editar provisión' : 'Nueva provisión'}
      onSave={save}
      onDelete={
        id
          ? () =>
              confirmDelete(initial?.concept ?? 'la provisión', () => {
                archiveProvision(db, id);
                router.back();
              })
          : undefined
      }
      error={error}>
      <TextField label="Concepto" value={concept} onChangeText={setConcept} placeholder="Impuesto de renta, SOAT" autoFocus={!id} />
      <MoneyField label="Monto anual" value={annual} onChangeText={setAnnual} currency="COP" />
      {parsedAnnual ? (
        <Hint>Para llegar a tiempo hay que apartar unos {formatMoney({ amount: Math.round(parsedAnnual / 12), currency: 'COP' })} al mes.</Hint>
      ) : null}
      <DateField label="Próxima fecha de pago" value={due} onChangeText={setDue} />
      <MoneyField label="Lo que llevas apartado" value={saved} onChangeText={setSaved} currency="COP" />
    </FormScreen>
  );
}
