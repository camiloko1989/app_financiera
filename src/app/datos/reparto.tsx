import { useRouter } from 'expo-router';
import { useState } from 'react';

import { loadFinancialContext } from '@/application/context';
import { db } from '@/data/db';
import { listMembers } from '@/data/repositories';
import { useDbQuery } from '@/data/use-query';
import { splitPercents } from '@/domain/household';
import { useSettings } from '@/features/settings/use-settings';
import { PrimaryButton } from '@/ui/Button';
import { Card, Hint } from '@/ui/Card';
import { TextField } from '@/ui/fields';
import { Screen } from '@/ui/Screen';
import { SegmentedControl } from '@/ui/SegmentedControl';

const MODE_OPTIONS = [
  { value: 'automatico', label: 'Automático' },
  { value: 'manual', label: 'Manual' },
] as const;

/** Proporción de reparto de los gastos compartidos (RF-4.1). */
export default function RepartoScreen() {
  const router = useRouter();
  const [settings, set] = useSettings();
  const members = useDbQuery(listMembers);
  const automatic = useDbQuery((d) => {
    const ctx = loadFinancialContext(d, { snapshotLimit: 1 });
    if (ctx.snapshots.length === 0) return null;
    return splitPercents({ ...ctx, settings: { ...ctx.settings, splitMode: 'automatico' } });
  });

  const [manual, setManual] = useState<Record<number, string>>(() =>
    Object.fromEntries(
      listMembers(db).map((m) => [m.id, String(settings.splitManual?.[m.id] ?? automatic?.get(m.id) ?? '')]),
    ),
  );
  const [error, setError] = useState<string | null>(null);

  const saveManual = () => {
    const values = members.map((m) => Number(manual[m.id]));
    if (values.some((v) => !Number.isInteger(v) || v < 0 || v > 100)) {
      setError('Cada porcentaje debe ser un número entero entre 0 y 100');
      return;
    }
    const total = values.reduce((a, b) => a + b, 0);
    if (total !== 100) {
      setError(`Los porcentajes suman ${total}%; deben sumar 100%`);
      return;
    }
    set('splitManual', Object.fromEntries(members.map((m, i) => [m.id, values[i]])));
    set('splitMode', 'manual');
    router.back();
  };

  return (
    <Screen
      title="Reparto de gastos"
      onBack={() => router.back()}
      footer={settings.splitMode === 'manual' ? <PrimaryButton label="Guardar porcentajes" onPress={saveManual} /> : undefined}>
      <SegmentedControl
        label="Cómo se reparten los gastos compartidos"
        options={MODE_OPTIONS}
        value={settings.splitMode}
        onChange={(v) => {
          setError(null);
          set('splitMode', v);
        }}
      />
      {settings.splitMode === 'automatico' ? (
        <Card>
          <Hint>Cada miembro pone según la proporción de su ingreso en el total del hogar.</Hint>
          {members.map((m) => (
            <Hint key={m.id}>
              {m.name}: {automatic?.get(m.id) ?? '—'}%
            </Hint>
          ))}
        </Card>
      ) : (
        <Card>
          {members.map((m) => (
            <TextField
              key={m.id}
              label={m.name}
              value={manual[m.id] ?? ''}
              onChangeText={(t) => setManual((prev) => ({ ...prev, [m.id]: t }))}
              keyboardType="number-pad"
              suffix="%"
              align="right"
            />
          ))}
          {error ? <Hint tone="danger">{error}</Hint> : null}
        </Card>
      )}
    </Screen>
  );
}
