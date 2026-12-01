import { getOnboardingStatus } from '@/application/setup';
import { useDbQuery } from '@/data/use-query';
import { OnboardingStep } from '@/features/setup/OnboardingStep';
import { AccountsSection } from '@/features/setup/sections';

export default function CuentasStep() {
  const { hasAccount } = useDbQuery(getOnboardingStatus);
  return (
    <OnboardingStep
      step={2}
      title="Tus cuentas"
      subtitle="Escribe el saldo de hoy de cada cuenta. Ese es tu punto de partida: desde ahí se mide cuánto ahorras cada mes."
      next="/onboarding/deudas"
      blockedReason={hasAccount ? null : 'Agrega al menos una cuenta para seguir.'}>
      <AccountsSection />
    </OnboardingStep>
  );
}
