import { OnboardingStep } from '@/features/setup/OnboardingStep';
import { DebtsSection } from '@/features/setup/sections';

export default function DeudasStep() {
  return (
    <OnboardingStep
      step={3}
      title="Deudas"
      subtitle="Lo que debes (y lo que te deben). Con la tasa de cada tarjeta, la app te dice cuánto pagarías de intereses en una compra a cuotas."
      next="/onboarding/gastos"
      skippable>
      <DebtsSection />
    </OnboardingStep>
  );
}
