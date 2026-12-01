// Grupos de ajustes que se comparten entre el último paso del onboarding y la pestaña Ajustes.
import { View } from 'react-native';

import { formatMoney } from '@/domain/money';
import { Card, Hint, SectionLabel } from '@/ui/Card';
import { Stepper } from '@/ui/fields';
import { SegmentedControl } from '@/ui/SegmentedControl';

import { useEmergencyBase, useSettings } from './use-settings';

const BASE_OPTIONS = [
  { value: 'hogar', label: 'Gasto del hogar' },
  { value: 'mi_parte', label: 'Mi parte' },
] as const;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function EmergencyFundSettings({ children }: { children?: React.ReactNode }) {
  const [s, set] = useSettings();
  const base = useEmergencyBase();
  return (
    <View style={{ gap: 12 }}>
      <SectionLabel>Fondo de emergencia</SectionLabel>
      <Card>
        <Stepper
          label="Meses mínimos"
          value={s.emergencyMinMonths}
          min={1}
          max={12}
          onChange={(v) => set('emergencyMinMonths', v)}
          unitLabel="meses"
        />
        <SegmentedControl
          label="Calcular sobre"
          options={BASE_OPTIONS}
          value={s.emergencyBase}
          onChange={(v) => set('emergencyBase', v)}
        />
        <Hint>
          {base
            ? `Objetivo: ${formatMoney({ amount: Math.round(base * s.emergencyMinMonths), currency: 'COP' }, { compact: true })} (${s.emergencyMinMonths} × ${formatMoney({ amount: base, currency: 'COP' }, { compact: true })})`
            : 'El objetivo se calcula cuando registres obligaciones o gastos.'}
        </Hint>
        {children}
      </Card>
    </View>
  );
}

export function MonthCloseSettings() {
  const [s, set] = useSettings();
  return (
    <View style={{ gap: 12 }}>
      <SectionLabel>Cierre de mes</SectionLabel>
      <Card>
        <Stepper
          label="Día del mes"
          value={s.monthCloseDay}
          min={1}
          max={28}
          onChange={(v) => set('monthCloseDay', v)}
          unitLabel="días"
        />
        <Stepper
          label="Si no lo hago, recordar a los"
          value={s.monthCloseRetryDays}
          min={1}
          max={7}
          onChange={(v) => set('monthCloseRetryDays', v)}
          format={(v) => plural(v, 'día', 'días')}
          unitLabel="días"
        />
      </Card>
    </View>
  );
}

export function AdviceSettings() {
  const [s, set] = useSettings();
  return (
    <View style={{ gap: 12 }}>
      <SectionLabel>Consejos</SectionLabel>
      <Card>
        <Stepper
          label="Máximo visibles"
          value={s.maxVisibleAdvice}
          min={1}
          max={5}
          onChange={(v) => set('maxVisibleAdvice', v)}
          unitLabel="consejos"
        />
        <Stepper
          label="Volver a mostrar descartados"
          value={s.adviceCooldownDays}
          min={7}
          max={180}
          step={7}
          onChange={(v) => set('adviceCooldownDays', v)}
          format={(v) => `${v} días`}
          unitLabel="días"
        />
      </Card>
    </View>
  );
}
