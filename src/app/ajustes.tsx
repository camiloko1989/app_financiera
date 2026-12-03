// Ajustes de la app (pantallas.md §4.7): se abre con el engranaje de Inicio. Todo se guarda al instante.
// Los datos financieros (cuentas, deudas, gastos) viven en la pestaña Mis datos.
import { useRouter } from 'expo-router';

import { SecuritySettings } from '@/features/security/SecuritySettings';
import { AdviceSettings, EmergencyFundSettings, MonthCloseSettings } from '@/features/settings/groups';
import { useSettings } from '@/features/settings/use-settings';
import { Card } from '@/ui/Card';
import { ListRow } from '@/ui/ListRow';
import { Screen } from '@/ui/Screen';

export default function AjustesScreen() {
  const router = useRouter();
  const [settings] = useSettings();

  return (
    <Screen title="Ajustes" onBack={() => router.back()}>
      <EmergencyFundSettings />
      <MonthCloseSettings />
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
    </Screen>
  );
}
