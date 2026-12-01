import { OnboardingStep } from '@/features/setup/OnboardingStep';
import { ObligationsSection, ProratedSection, ProvisionsSection } from '@/features/setup/sections';

export default function GastosStep() {
  return (
    <OnboardingStep
      step={4}
      title="Gastos fijos"
      subtitle="Con esto se calcula cuánto gasta el hogar al mes, el tamaño del fondo de emergencia y el reparto de los compartidos."
      next="/onboarding/metas"
      skippable>
      <ObligationsSection />
      <ProratedSection />
      <ProvisionsSection />
    </OnboardingStep>
  );
}
