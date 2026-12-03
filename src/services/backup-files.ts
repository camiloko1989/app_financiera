// Archivos del backup: escribirlo y compartirlo (Drive, correo, WhatsApp…), y elegir uno para restaurar.
// La frase se guarda en Secure Store para no pedirla en cada exportación (docs/arquitectura.md §8).
import { getRandomBytes } from 'expo-crypto';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import * as Sharing from 'expo-sharing';

import type { RandomBytes } from './backup-crypto';

const PASSPHRASE_KEY = 'backup-passphrase';

export const randomBytes: RandomBytes = (n) => getRandomBytes(n);

/** Escribe el backup en la caché y abre la hoja de compartir. */
export async function shareBackupFile(fileName: string, contents: string): Promise<void> {
  const file = new File(Paths.cache, fileName);
  if (file.exists) file.delete();
  file.create();
  file.write(contents);
  if (!(await Sharing.isAvailableAsync())) throw new Error('Compartir no está disponible en este dispositivo');
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    dialogTitle: 'Guardar backup',
    UTI: 'public.json',
  });
}

/** Abre el selector de archivos; devuelve el contenido o null si se canceló. */
export async function pickBackupFile(): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'application/octet-stream', '*/*'],
    copyToCacheDirectory: true,
  });
  if (result.canceled || !result.assets[0]) return null;
  return new File(result.assets[0].uri).text();
}

export async function getSavedPassphrase(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(PASSPHRASE_KEY);
  } catch {
    return null;
  }
}

export async function savePassphrase(passphrase: string): Promise<void> {
  await SecureStore.setItemAsync(PASSPHRASE_KEY, passphrase);
}

export async function forgetPassphrase(): Promise<void> {
  await SecureStore.deleteItemAsync(PASSPHRASE_KEY);
}
