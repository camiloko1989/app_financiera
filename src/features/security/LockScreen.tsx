import { Lock } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { authenticate } from '@/services/local-auth';
import { PrimaryButton } from '@/ui/Button';
import { colors, space, typography } from '@/ui/theme';

/** Cubre toda la app mientras está bloqueada. Pide la huella al aparecer. */
export function LockScreen({ onUnlock }: { onUnlock: () => void }) {
  const [failed, setFailed] = useState(false);

  const tryUnlock = async () => {
    setFailed(false);
    if (await authenticate()) onUnlock();
    else setFailed(true);
  };

  // pide la huella al aparecer
  useEffect(() => {
    let alive = true;
    void authenticate().then((ok) => {
      if (!alive) return;
      if (ok) onUnlock();
      else setFailed(true);
    });
    return () => {
      alive = false;
    };
  }, [onUnlock]);

  return (
    <SafeAreaView style={styles.overlay}>
      <View style={styles.content}>
        <Lock color={colors.accent} size={40} strokeWidth={2} />
        <Text style={styles.title} accessibilityRole="header">
          App Financiera está bloqueada
        </Text>
        <Text style={styles.body}>Usa tu huella o el PIN del celular para entrar.</Text>
        {failed ? <Text style={styles.error}>No se pudo verificar. Intenta de nuevo.</Text> : null}
      </View>
      <PrimaryButton label="Desbloquear" onPress={tryUnlock} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.bg,
    padding: space.xl,
    justifyContent: 'space-between',
  },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md },
  title: { ...typography.title, color: colors.text, textAlign: 'center' },
  body: { ...typography.body, color: colors.textBody, textAlign: 'center' },
  error: { ...typography.label, color: colors.danger.fg, textAlign: 'center' },
});
