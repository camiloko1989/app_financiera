import { useRouter } from 'expo-router';
import { useState } from 'react';

import { completeOnboarding, getOnboardingStatus } from '@/application/setup';
import { db } from '@/data/db';
import { useDbQuery } from '@/data/use-query';
import { EmergencyFundSettings, MonthCloseSettings } from '@/features/settings/groups';
import { OnboardingStep } from '@/features/setup/OnboardingStep';
import { Hint } from '@/ui/Card';

export default function AjustesStep() {
  const router = useRouter();
  const { canFinish } = useDbQuery(getOnboardingStatus);
  const [error, setError] = useState<string | null>(null);

  const finish = () => {
    try {
      completeOnboarding(db);
      router.replace('/');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo terminar');
    }
  };

  return (
    <OnboardingStep
      step={6}
      title="Últimos ajustes"
      subtitle="Ya vienen con valores recomendados. Puedes cambiarlos cuando quieras en Ajustes."
      onNext={finish}
      nextLabel="Terminar"
      blockedReason={canFinish ? null : 'Falta al menos un ingreso y una cuenta (pasos 1 y 2).'}>
      <EmergencyFundSettings />
      <MonthCloseSettings />
      {error ? <Hint tone="danger">{error}</Hint> : null}
    </OnboardingStep>
  );
}
