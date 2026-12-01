import { getOnboardingStatus } from '@/application/setup';
import { useDbQuery } from '@/data/use-query';
import { OnboardingStep } from '@/features/setup/OnboardingStep';
import { MembersSection } from '@/features/setup/sections';

export default function HogarStep() {
  const { hasIncome } = useDbQuery(getOnboardingStatus);
  return (
    <OnboardingStep
      step={1}
      title="Tu hogar"
      subtitle="Agrega a las personas del hogar y sus ingresos. Con ellos se calcula cuánto le toca a cada uno de los gastos compartidos."
      next="/onboarding/cuentas"
      blockedReason={hasIncome ? null : 'Agrega al menos un miembro con su ingreso para seguir.'}>
      <MembersSection />
    </OnboardingStep>
  );
}
