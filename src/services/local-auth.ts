// Bloqueo con huella, rostro o el PIN del dispositivo (docs/arquitectura.md §8).
import * as LocalAuthentication from 'expo-local-authentication';

/** El dispositivo tiene algún bloqueo (huella, rostro o PIN/patrón) con el que se puede autenticar. */
export async function canAuthenticate(): Promise<boolean> {
  try {
    return (await LocalAuthentication.getEnrolledLevelAsync()) !== LocalAuthentication.SecurityLevel.NONE;
  } catch {
    return false;
  }
}

/** Pide huella o, si no hay, el PIN del dispositivo. true si se autenticó. */
export async function authenticate(promptMessage = 'Desbloquea App Financiera'): Promise<boolean> {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel: 'Cancelar',
      fallbackLabel: 'Usar PIN',
      disableDeviceFallback: false,
    });
    return result.success;
  } catch {
    return false;
  }
}
