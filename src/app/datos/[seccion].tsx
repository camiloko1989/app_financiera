import { useLocalSearchParams, useRouter } from 'expo-router';

import {
  AccountsSection,
  DebtsSection,
  GoalsSection,
  MembersSection,
  ObligationsSection,
  ProratedSection,
  ProvisionsSection,
} from '@/features/setup/sections';
import { Screen } from '@/ui/Screen';

const SECTIONS = {
  hogar: { title: 'Miembros e ingresos', render: () => <MembersSection /> },
  cuentas: { title: 'Cuentas', render: () => <AccountsSection /> },
  deudas: { title: 'Deudas', render: () => <DebtsSection /> },
  gastos: {
    title: 'Gastos fijos',
    render: () => (
      <>
        <ObligationsSection />
        <ProratedSection />
        <ProvisionsSection />
      </>
    ),
  },
  metas: { title: 'Metas', render: () => <GoalsSection /> },
} as const;

export type DataSection = keyof typeof SECTIONS;

/** Una sección de datos suelta (enlaces desde consejos y el cierre); la pestaña Mis datos las muestra todas. */
export default function DatosScreen() {
  const router = useRouter();
  const { seccion } = useLocalSearchParams<{ seccion: string }>();
  const section = SECTIONS[seccion as DataSection] ?? SECTIONS.hogar;
  return (
    <Screen title={section.title} onBack={() => router.back()}>
      {section.render()}
    </Screen>
  );
}
