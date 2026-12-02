// Alta y edición de metas (onboarding, Ajustes y la pestaña Metas).
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { db } from '@/data/db';
import { archiveGoal, createGoal, listAccounts, listGoals, updateGoal } from '@/data/repositories';
import { useDbQuery } from '@/data/use-query';
import { formatDateInput, parseDateInput } from '@/domain/dates';
import { formatMoneyInput, parseMoneyInput } from '@/domain/money';
import type { GoalKind } from '@/domain/types';
import { confirmDelete, FormScreen, trySave, useIdParam } from '@/features/setup/form-kit';
import { Card, Hint, SectionLabel } from '@/ui/Card';
import { DateField, MoneyField, SwitchRow, TextField } from '@/ui/fields';
import { SegmentedControl } from '@/ui/SegmentedControl';

const KIND_OPTIONS = [
  { value: 'acumular', label: 'Llegar a un monto' },
  { value: 'aporte_recurrente', label: 'Aporte mensual' },
] as const;

export default function MetaScreen() {
  const router = useRouter();
  const id = useIdParam();
  const [initial] = useState(() => (id ? listGoals(db).find((g) => g.id === id) : undefined));
  const accounts = useDbQuery((d) => listAccounts(d));

  const [name, setName] = useState(initial?.name ?? '');
  const [kind, setKind] = useState<GoalKind>(initial?.kind ?? 'acumular');
  const [target, setTarget] = useState(initial?.targetAmount != null ? formatMoneyInput(initial.targetAmount, 'COP') : '');
  const [date, setDate] = useState(initial?.targetDate ? formatDateInput(initial.targetDate) : '');
  const [monthly, setMonthly] = useState(
    initial?.monthlyContribution != null ? formatMoneyInput(initial.monthlyContribution, 'COP') : '',
  );
  const [linked, setLinked] = useState<number[]>(initial?.accountIds ?? []);
  const [error, setError] = useState<string | null>(null);

  const toggle = (accountId: number, on: boolean) =>
    setLinked((prev) => (on ? [...prev, accountId] : prev.filter((x) => x !== accountId)));

  const save = () => {
    if (!name.trim()) return fail('Escribe el nombre de la meta');
    const targetAmount = kind === 'acumular' && target.trim() ? parseMoneyInput(target, 'COP') : null;
    if (kind === 'acumular' && (!targetAmount || targetAmount <= 0)) return fail('Escribe el monto objetivo');
    const targetDate = kind === 'acumular' && date.trim() ? parseDateInput(date) : null;
    if (kind === 'acumular' && date.trim() && !targetDate) return fail('La fecha no es válida');
    const monthlyContribution = monthly.trim() ? parseMoneyInput(monthly, 'COP') : null;
    if (monthly.trim() && (monthlyContribution === null || monthlyContribution <= 0)) return fail('El aporte no es válido');
    if (kind === 'aporte_recurrente' && !monthlyContribution) return fail('Escribe el aporte mensual');
    const data = { name: name.trim(), kind, targetAmount, targetDate, monthlyContribution };
    return trySave(setError, () => (id ? updateGoal(db, id, data, linked) : createGoal(db, data, linked)));
  };

  function fail(message: string) {
    setError(message);
    return false;
  }

  return (
    <FormScreen
      title={id ? 'Editar meta' : 'Nueva meta'}
      onSave={save}
      onDelete={
        id
          ? () =>
              confirmDelete(initial?.name ?? 'la meta', () => {
                archiveGoal(db, id);
                router.back();
              })
          : undefined
      }
      error={error}>
      <TextField label="Nombre" value={name} onChangeText={setName} placeholder="Viaje a Japón" autoFocus={!id} />
      <SegmentedControl label="Tipo" options={KIND_OPTIONS} value={kind} onChange={setKind} />
      {kind === 'acumular' ? (
        <>
          <MoneyField label="Monto objetivo" value={target} onChangeText={setTarget} currency="COP" />
          <DateField label="Fecha objetivo (opcional)" value={date} onChangeText={setDate} clearable minimumDate={new Date()} />
        </>
      ) : null}
      <MoneyField
        label={kind === 'acumular' ? 'Aporte mensual (opcional)' : 'Aporte mensual'}
        value={monthly}
        onChangeText={setMonthly}
        currency="COP"
        hint={kind === 'acumular' ? 'Con él calculamos cuándo llegas.' : undefined}
      />
      {accounts.length ? (
        <View style={{ gap: 12 }}>
          <SectionLabel>Cuentas de la meta</SectionLabel>
          <Hint>
            {kind === 'acumular'
              ? 'El avance es la suma de los saldos de estas cuentas.'
              : 'Donde haces el aporte: con lo que registres en el cierre sabemos si lo cumpliste.'}
          </Hint>
          <Card>
            {accounts.map((a) => (
              <SwitchRow key={a.id} label={a.name} value={linked.includes(a.id)} onValueChange={(on) => toggle(a.id, on)} />
            ))}
          </Card>
        </View>
      ) : null}
    </FormScreen>
  );
}
