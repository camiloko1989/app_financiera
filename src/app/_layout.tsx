import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from '@expo-google-fonts/inter';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { getSetting } from '@/data/repositories';
import { useDatabase } from '@/data/use-database';
import { useDbQuery } from '@/data/use-query';
import { useMonthCloseReminders } from '@/features/month-close/use-reminders';
import { LockScreen } from '@/features/security/LockScreen';
import { useAppLock } from '@/features/security/use-app-lock';
import { configureNotifications } from '@/services/notifications';
import { colors, space } from '@/ui/theme';

SplashScreen.preventAutoHideAsync();
configureNotifications();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });
  const { success: dbReady, error: dbError } = useDatabase();

  const ready = (fontsLoaded || fontError) && (dbReady || dbError);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  if (dbError) {
    return (
      <View style={styles.error}>
        <Text style={styles.errorText}>No se pudo abrir la base de datos: {dbError.message}</Text>
      </View>
    );
  }

  return <AppStack />;
}

/** Se monta después de las migraciones: hasta entonces no se puede leer la base. */
function AppStack() {
  const onboarded = useDbQuery((d) => getSetting(d, 'onboardingCompleted'));
  useMonthCloseReminders(onboarded);
  const lockEnabled = useDbQuery((d) => getSetting(d, 'lockEnabled'));
  const { locked, unlock } = useAppLock(lockEnabled);
  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
        }}>
        {/* Hasta terminar el asistente (M1) todo lleva al onboarding. */}
        <Stack.Protected guard={onboarded} redirectTo="/onboarding">
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="cierre" />
          <Stack.Screen name="lo-compro" />
          <Stack.Screen name="ajustes" />
        </Stack.Protected>
        <Stack.Protected guard={!onboarded} redirectTo="/">
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        {/* editar/* y datos/* quedan fuera de los guards: se usan en el onboarding, en Mis datos y en Ajustes. */}
      </Stack>
      {/* Bloqueo con huella o PIN (fase 8): tapa la app, que sigue montada debajo. */}
      {locked ? <LockScreen onUnlock={unlock} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  error: { flex: 1, justifyContent: 'center', padding: space.xl, backgroundColor: colors.bg },
  errorText: { color: colors.danger.fg, fontSize: 14 },
});
