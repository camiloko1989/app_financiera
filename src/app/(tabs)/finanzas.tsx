// Mis datos (pantallas.md §4.7): las finanzas del hogar, a la vista y editables.
// Los ajustes de la app (seguridad, backup, IA, fondo, cierre) están aparte, en /ajustes.
import { useRouter } from 'expo-router';

import { listAccounts } from '@/data/repositories';
import { useDbQuery } from '@/data/use-query';
import {
  AccountsSection,
  DebtsSection,
  MembersSection,
  ObligationsSection,
  ProratedSection,
  ProvisionsSection,
} from '@/features/setup/sections';
import { Card } from '@/ui/Card';
import { ListRow } from '@/ui/ListRow';
import { Screen } from '@/ui/Screen';

export default function MisDatosScreen() {
  const router = useRouter();
  const immediate = useDbQuery((d) => listAccounts(d).filter((a) => a.liquidity === 'inmediata'));
  const counting = immediate.filter((a) => a.countsAsLiquidity).length;

  return (
    <Screen title="Mis datos" subtitle="Lo que sabe la app de tus finanzas. Toca cualquier fila para editarla.">
      <MembersSection />
      <AccountsSection />
      {immediate.length ? (
        <Card padded={false}>
          <ListRow
            label="Cuentas que cuentan"
            detail="Las que suman al fondo de emergencia"
            value={`${counting} de ${immediate.length}`}
            onPress={() => router.push('/datos/liquidez')}
            last
          />
        </Card>
      ) : null}
      <DebtsSection />
      <ObligationsSection />
      <ProratedSection />
      <ProvisionsSection />
    </Screen>
  );
}
