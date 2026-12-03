import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { colors, space, typography } from '@/ui/theme';

const STEPS = [
  ['Hogar', 'Quiénes son y cuánto ganan'],
  ['Cuentas', 'Dónde está la plata hoy'],
  ['Deudas', 'Tarjetas, créditos y préstamos'],
  ['Gastos fijos', 'Obligaciones, prorrateados y provisiones'],
  ['Metas', 'Para qué estás ahorrando'],
  ['Ajustes', 'Fondo de emergencia y día del cierre'],
] as const;

/** Bienvenida del asistente (M1). */
export default function BienvenidaScreen() {
  const router = useRouter();
  return (
    <Screen
      title="Configuremos tus finanzas"
      footer={<PrimaryButton label="Empezar" onPress={() => router.push('/onboarding/hogar')} />}>
      <Text style={styles.body}>
        Son 6 pasos y toma unos 5 minutos. Solo los dos primeros son obligatorios: lo demás lo puedes
        completar después desde Mis datos. Todo se guarda en este celular.
      </Text>
      <Card>
        {STEPS.map(([title, detail], i) => (
          <View key={title} style={styles.row}>
            <Text style={styles.num}>{i + 1}</Text>
            <View style={styles.texts}>
              <Text style={styles.title}>{title}</Text>
              <Text style={styles.detail}>{detail}</Text>
            </View>
          </View>
        ))}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { ...typography.body, color: colors.textBody },
  row: { flexDirection: 'row', gap: space.md, alignItems: 'center' },
  num: { ...typography.metric, color: colors.accent, width: 20, textAlign: 'center' },
  texts: { flex: 1 },
  title: { ...typography.cardTitle, color: colors.text },
  detail: { ...typography.caption, color: colors.textMuted },
});
