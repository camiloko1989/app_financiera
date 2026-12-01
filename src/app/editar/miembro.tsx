import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { db } from '@/data/db';
import {
  createIncome,
  createMember,
  deleteMember,
  getPrimaryMember,
  listIncomes,
  listMembers,
  updateMember,
} from '@/data/repositories';
import { useDbQuery } from '@/data/use-query';
import { formatMoney, parseMoneyInput } from '@/domain/money';
import type { Currency, Frequency } from '@/domain/types';
import { confirmDelete, FormScreen, trySave, useIdParam } from '@/features/setup/form-kit';
import {
  CURRENCY_OPTIONS,
  FREQUENCY_LABEL,
  FREQUENCY_OPTIONS,
  INCOME_KIND_OPTIONS,
  INCOME_PROFILE_OPTIONS,
} from '@/features/setup/labels';
import { TextButton } from '@/ui/Button';
import { Card, Hint, SectionLabel } from '@/ui/Card';
import { MoneyField, SwitchRow, TextField } from '@/ui/fields';
import { ListRow } from '@/ui/ListRow';
import { SegmentedControl } from '@/ui/SegmentedControl';

type Profile = (typeof INCOME_PROFILE_OPTIONS)[number]['value'];
type Kind = (typeof INCOME_KIND_OPTIONS)[number]['value'];

export default function MiembroScreen() {
  const router = useRouter();
  const id = useIdParam();
  const [initial] = useState(() => (id ? listMembers(db).find((m) => m.id === id) : undefined));
  const isFirst = useState(() => getPrimaryMember(db) === undefined)[0];

  const [name, setName] = useState(initial?.name ?? '');
  const [profile, setProfile] = useState<Profile>(initial?.incomeProfile ?? 'empleado');
  const [isPrimary, setIsPrimary] = useState(initial?.isPrimary ?? isFirst);
  // Primer ingreso: solo al crear el miembro.
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<Currency>('COP');
  const [kind, setKind] = useState<Kind>('fijo');
  const [frequency, setFrequency] = useState<Frequency>('mensual');
  const [error, setError] = useState<string | null>(null);

  const incomes = useDbQuery((d) => (id ? listIncomes(d, id) : []));

  const save = () => {
    if (!name.trim()) {
      setError('Escribe el nombre');
      return false;
    }
    const parsed = amount.trim() ? parseMoneyInput(amount, currency) : null;
    if (!id && amount.trim() && (parsed === null || parsed <= 0)) {
      setError('El ingreso no es un monto válido');
      return false;
    }
    return trySave(setError, () => {
      if (id) {
        updateMember(db, id, { name: name.trim(), incomeProfile: profile, isPrimary: isPrimary || undefined });
        return;
      }
      db.transaction((tx) => {
        const m = createMember(tx, { name: name.trim(), incomeProfile: profile, isPrimary });
        if (parsed) createIncome(tx, { memberId: m.id, amount: parsed, currency, kind, frequency });
      });
    });
  };

  const remove = id
    ? () =>
        confirmDelete(initial?.name ?? 'miembro', () => {
          if (trySave(setError, () => deleteMember(db, id))) router.back();
        }, 'Se borran también sus ingresos.')
    : undefined;

  return (
    <FormScreen
      title={id ? 'Editar miembro' : 'Nuevo miembro'}
      onSave={save}
      onDelete={initial && !initial.isPrimary ? remove : undefined}
      error={error}>
      <TextField label="Nombre" value={name} onChangeText={setName} placeholder="Camilo" autoFocus={!id} />
      <SegmentedControl label="Perfil de ingreso" options={INCOME_PROFILE_OPTIONS} value={profile} onChange={setProfile} />
      {!initial?.isPrimary ? (
        <SwitchRow
          label="Es quien usa la app"
          hint="La liquidez y los consejos se calculan para esta persona."
          value={isPrimary}
          onValueChange={setIsPrimary}
        />
      ) : null}

      {id ? (
        <View style={{ gap: 12 }}>
          <SectionLabel>Ingresos</SectionLabel>
          {incomes.length ? (
            <Card padded={false}>
              {incomes.map((inc, i) => (
                <ListRow
                  key={inc.id}
                  label={inc.concept || (inc.kind === 'fijo' ? 'Ingreso fijo' : 'Ingreso variable')}
                  detail={FREQUENCY_LABEL[inc.frequency]}
                  value={formatMoney({ amount: inc.amount, currency: inc.currency })}
                  last={i === incomes.length - 1}
                  onPress={() =>
                    router.push({ pathname: '/editar/ingreso', params: { member: String(id), id: String(inc.id) } })
                  }
                />
              ))}
            </Card>
          ) : (
            <Hint>Sin ingresos. Se necesitan para el reparto del hogar y la carga de deuda.</Hint>
          )}
          <TextButton
            label="+ Agregar ingreso"
            onPress={() => router.push({ pathname: '/editar/ingreso', params: { member: String(id) } })}
          />
        </View>
      ) : (
        <View style={{ gap: 16 }}>
          <SectionLabel>Ingreso principal</SectionLabel>
          <MoneyField label="Monto" value={amount} onChangeText={setAmount} currency={currency} hint="Neto, lo que te llega a la cuenta." />
          <SegmentedControl label="Moneda" options={CURRENCY_OPTIONS} value={currency} onChange={setCurrency} />
          <SegmentedControl label="Tipo" options={INCOME_KIND_OPTIONS} value={kind} onChange={setKind} />
          <SegmentedControl label="Frecuencia" options={FREQUENCY_OPTIONS.slice(0, 2)} value={frequency} onChange={setFrequency} />
          <Hint>Si tiene más ingresos (bonos, arriendos), los agregas después de guardar.</Hint>
        </View>
      )}
    </FormScreen>
  );
}
