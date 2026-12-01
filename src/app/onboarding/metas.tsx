import { OnboardingStep } from '@/features/setup/OnboardingStep';
import { GoalsSection } from '@/features/setup/sections';

export default function MetasStep() {
  return (
    <OnboardingStep
      step={5}
      title="Metas"
      subtitle="Para qué estás ahorrando, en orden de importancia. El fondo de emergencia se agrega solo como la primera."
      next="/onboarding/ajustes"
      skippable>
      <GoalsSection />
    </OnboardingStep>
  );
}
