import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { listAccounts, listDebts } from '@/data/repositories';
import { useDbQuery } from '@/data/use-query';
import { SecuritySettings } from '@/features/security/SecuritySettings';
import { AdviceSettings, EmergencyFundSettings, MonthCloseSettings } from '@/features/settings/groups';
import { useSettings } from '@/features/settings/use-settings';
import { rateLabel } from '@/features/setup/labels';
import { Card, SectionLabel } from '@/ui/Card';
import { ListRow } from '@/ui/ListRow';
import { Screen } from '@/ui/Screen';

/** Ajustes (pantallas.md §4.7): todo se guarda al instante. */
export default function AjustesScreen() {
  const router = useRouter();
  const [settings] = useSettings();
  const immediate = useDbQuery((d) => listAccounts(d).filter((a) => a.liquidity === 'inmediata'));
  const credit = useDbQuery((d) => listDebts(d).filter((x) => x.direction === 'debo' && x.kind !== 'informal'));
  const counting = immediate.filter((a) => a.countsAsLiquidity).length;

  return (
    <Screen title="Ajustes">
      <EmergencyFundSettings />
      <Card padded={false}>
        <ListRow
          label="Cuentas que cuentan"
          value={`${counting} de ${immediate.length}`}
          onPress={() => router.push('/datos/liquidez')}
          last
        />
      </Card>

      <MonthCloseSettings />

      {credit.length ? (
        <View style={{ gap: 12 }}>
          <SectionLabel>Tarjetas y créditos</SectionLabel>
          <Card padded={false}>
            {credit.map((d, i) => (
              <ListRow
                key={d.id}
                label={d.name}
                value={rateLabel(d.rateBps, d.rateUnit) ?? 'Sin tasa'}
                last={i === credit.length - 1}
                onPress={() => router.push({ pathname: '/editar/deuda', params: { id: String(d.id) } })}
              />
            ))}
          </Card>
        </View>
      ) : null}

      <View style={{ gap: 12 }}>
        <SectionLabel>Hogar</SectionLabel>
        <Card padded={false}>
          <ListRow
            label="Reparto de gastos"
            value={settings.splitMode === 'manual' ? 'Manual' : 'Automático por ingreso'}
            onPress={() => router.push('/datos/reparto')}
            last
          />
        </Card>
      </View>

      <AdviceSettings />
      <Card padded={false}>
        <ListRow
          label="Asistente con IA"
          detail="Consejos en lenguaje natural y preguntas sobre compras"
          value={settings.llmProxyUrl ? (settings.llmEnabled ? 'Activo' : 'Pausado') : 'Sin conectar'}
          onPress={() => router.push('/datos/asistente')}
          last
        />
      </Card>

      <SecuritySettings />

      <View style={{ gap: 12 }}>
        <SectionLabel>Mis datos</SectionLabel>
        <Card padded={false}>
          <ListRow label="Miembros e ingresos" onPress={() => router.push('/datos/hogar')} />
          <ListRow label="Cuentas" onPress={() => router.push('/datos/cuentas')} />
          <ListRow label="Deudas" onPress={() => router.push('/datos/deudas')} />
          <ListRow label="Gastos fijos" detail="Obligaciones, prorrateados y provisiones" onPress={() => router.push('/datos/gastos')} />
          <ListRow label="Metas" onPress={() => router.push('/datos/metas')} last />
        </Card>
      </View>
    </Screen>
  );
}
