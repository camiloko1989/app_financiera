import { useRouter, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/ui/Button';
import { Hint } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { colors, radius, space, typography } from '@/ui/theme';

export const ONBOARDING_STEPS = 6;

type Props = {
  step: number;
  title: string;
  subtitle: string;
  children: ReactNode;
  /** a dónde va "Siguiente" */
  next?: Href;
  /** reemplaza la acción de "Siguiente" (último paso) */
  onNext?: () => void;
  nextLabel?: string;
  /** mensaje si aún no se puede seguir (pasos obligatorios, RF-1.2) */
  blockedReason?: string | null;
  /** paso opcional (RF-1.2) */
  skippable?: boolean;
};

export function OnboardingStep({
  step,
  title,
  subtitle,
  children,
  next,
  onNext,
  nextLabel = 'Siguiente',
  blockedReason,
  skippable,
}: Props) {
  const router = useRouter();
  const go = () => (onNext ? onNext() : next && router.push(next));
  return (
    <Screen
      title={title}
      onBack={step > 1 ? () => router.back() : undefined}
      footer={
        <>
          {blockedReason ? (
            <Hint>{blockedReason}</Hint>
          ) : skippable ? (
            <Hint>Opcional: lo puedes completar después en Mis datos.</Hint>
          ) : null}
          <PrimaryButton label={nextLabel} onPress={go} disabled={!!blockedReason} />
        </>
      }>
      <View style={styles.progress} accessible accessibilityLabel={`Paso ${step} de ${ONBOARDING_STEPS}`}>
        <Text style={styles.stepText}>
          Paso {step} de {ONBOARDING_STEPS}
        </Text>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${(step / ONBOARDING_STEPS) * 100}%` }]} />
        </View>
      </View>
      <Text style={styles.subtitle}>{subtitle}</Text>
      {children}
    </Screen>
  );
}

const styles = StyleSheet.create({
  progress: { gap: space.xs },
  stepText: { ...typography.overline, color: colors.textMuted },
  track: { height: 6, borderRadius: radius.pill, backgroundColor: colors.border, overflow: 'hidden' },
  fill: { height: 6, backgroundColor: colors.accent },
  subtitle: { ...typography.body, color: colors.textBody },
});
